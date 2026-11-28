const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const {
  required,
  toPositiveNumber,
  toNonNegativeInt,
} = require("../utils/validation");
const { normalizeRole } = require("../middleware/rbacMiddleware");

const validStatuses = ["pending", "approved", "rejected"];

const getPlantName = (body = {}) => {
  return body.plant_name || body.name;
};


/*
 * Convert incoming plant data into a safe database-ready object.
 *
 * IMPORTANT SECURITY RULE:
 * Vendor ownership NEVER comes from req.body.
 *
 * Vendor ID and vendor name are taken from the authenticated
 * user that is fetched from the database.
 */
const mapPlantBody = (body, currentUser = {}) => {
  const plantName = getPlantName(body);
  const role = normalizeRole(currentUser.role);

  const isVendor = role === "vendor";

  return {
    name: plantName,

    plant_name: plantName,

    scientific_name: body.scientific_name,

    medicinal_uses:
      body.medicinal_uses || null,

    description:
      body.description || null,

    price:
      toPositiveNumber(body.price, 0),

    category:
      body.category || null,

    stock_quantity:
      toNonNegativeInt(
        body.stock_quantity,
        0
      ),

    seed_available:
      body.seed_available === true ||
      body.seed_available === "true" ||
      body.seed_available === 1 ||
      body.seed_available === "1"
        ? 1
        : 0,

    /*
     * SECURITY:
     *
     * Vendor:
     *   vendor_id comes ONLY from authenticated user.
     *
     * Admin:
     *   admin may optionally assign a vendor.
     */
    vendor_id: isVendor
      ? currentUser.id
      : body.vendor_id || null,

    /*
     * SECURITY:
     *
     * Vendor name also comes from the authenticated
     * user's database record.
     */
    vendor_name: isVendor
      ? currentUser.name || null
      : body.vendor_name || null,

    image_url:
      body.image_url || null,

    model_url:
      body.model_url || null,

    /*
     * Vendors submit plants for approval.
     *
     * Admin can create an already-approved plant.
     */
    status:
      role === "admin"
        ? body.status || "approved"
        : "pending",
  };
};


/*
 * Check whether the current user can access a plant.
 *
 * Vendors may only modify their own plants.
 */
const assertPlantAccess = async (
  plantId,
  req
) => {
  const [rows] = await db
    .promise()
    .query(
      "SELECT * FROM plants WHERE id = ?",
      [plantId]
    );

  if (!rows.length) {
    return {
      error: "Plant not found",
      status: 404,
    };
  }

  const role = normalizeRole(
    req.userRole
  );

  /*
   * Vendor ownership check.
   *
   * A plant with NULL vendor_id is not automatically
   * considered owned by the current vendor.
   */
  if (
    role === "vendor" &&
    Number(rows[0].vendor_id) !==
      Number(req.userId)
  ) {
    return {
      error: "Unauthorized",
      status: 403,
    };
  }

  return {
    plant: rows[0],
  };
};


/*
 * GET /api/plants
 *
 * Fetch plants with filtering, sorting and pagination.
 */
exports.getPlants = asyncHandler(
  async (req, res) => {
    const {
      status,
      category,
      minPrice,
      maxPrice,
      medicinal_uses,
      seed_available,
      sort = "newest",
    } = req.query;

    const page = Math.max(
      parseInt(
        req.query.page || "1",
        10
      ),
      1
    );

    const limit = Math.min(
      Math.max(
        parseInt(
          req.query.limit || "12",
          10
        ),
        1
      ),
      100
    );

    const offset =
      (page - 1) * limit;

    const where = [];
    const params = [];

    /*
     * Marketplace normally shows approved plants.
     */
    where.push("status = ?");
    params.push(
      status || "approved"
    );

    if (category) {
      where.push("category = ?");
      params.push(category);
    }

    if (minPrice) {
      where.push("price >= ?");
      params.push(
        Number(minPrice)
      );
    }

    if (maxPrice) {
      where.push("price <= ?");
      params.push(
        Number(maxPrice)
      );
    }

    if (medicinal_uses) {
      where.push(
        "medicinal_uses LIKE ?"
      );

      params.push(
        `%${medicinal_uses}%`
      );
    }

    if (
      seed_available !== undefined
    ) {
      where.push(
        "seed_available = ?"
      );

      params.push(
        seed_available === "true" ||
        seed_available === "1"
          ? 1
          : 0
      );
    }

    const orderBy = {
      price:
        "price ASC",

      newest:
        "created_at DESC",

      popularity:
        "popularity DESC",

      alphabetical:
        "COALESCE(plant_name, name) ASC",
    }[sort] || "created_at DESC";

    const whereSql = where.length
      ? `WHERE ${where.join(
          " AND "
        )}`
      : "";

    const [rows] =
      await db.promise().query(
        `SELECT *
         FROM plants
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`,
        [
          ...params,
          limit,
          offset,
        ]
      );

    const [countRows] =
      await db.promise().query(
        `SELECT COUNT(*) AS total
         FROM plants
         ${whereSql}`,
        params
      );

    return sendSuccess(
      res,
      "Plants fetched successfully",
      {
        items: rows,

        pagination: {
          page,

          limit,

          total:
            countRows[0].total,

          pages:
            Math.ceil(
              countRows[0].total /
                limit
            ),
        },
      }
    );
  }
);


/*
 * GET /api/plants/search
 */
exports.searchPlants =
  asyncHandler(
    async (req, res) => {
      const term =
        req.query.name ||
        req.query.q ||
        "";

      const [rows] =
        await db.promise().query(
          `SELECT *
           FROM plants
           WHERE status = 'approved'
             AND (
               COALESCE(
                 plant_name,
                 name
               ) LIKE ?

               OR scientific_name LIKE ?

               OR medicinal_uses LIKE ?
             )

           ORDER BY
             popularity DESC,
             COALESCE(
               plant_name,
               name
             ) ASC`,
          [
            `%${term}%`,
            `%${term}%`,
            `%${term}%`,
          ]
        );

      return sendSuccess(
        res,
        "Search completed",
        rows
      );
    }
  );


/*
 * GET /api/plants/vendor/:vendorId
 *
 * Vendor dashboard uses its own authenticated ID.
 */
exports.getVendorPlants =
  asyncHandler(
    async (req, res) => {
      const requestedVendorId =
        Number(
          req.params.vendorId
        );

      const role =
        normalizeRole(
          req.userRole
        );

      /*
       * Vendors may ONLY request their own plants.
       */
      if (
        role === "vendor" &&
        requestedVendorId !==
          Number(req.userId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      const [rows] =
        await db.promise().query(
          `SELECT *
           FROM plants
           WHERE vendor_id = ?
           ORDER BY created_at DESC`,
          [requestedVendorId]
        );

      return sendSuccess(
        res,
        "Vendor plants fetched successfully",
        rows
      );
    }
  );


/*
 * POST /api/plants
 * POST /api/plants/add
 *
 * Add a new plant.
 */
exports.addPlant =
  asyncHandler(
    async (req, res) => {
      /*
       * Validate required fields first.
       */
      const validationError =
        required(
          {
            ...req.body,

            plant_name:
              getPlantName(
                req.body
              ),
          },
          [
            "plant_name",
            "scientific_name",
          ]
        );

      if (validationError) {
        return sendError(
          res,
          validationError,
          400
        );
      }


      /*
       * IMPORTANT SECURITY FIX
       *
       * Do NOT use:
       *
       * req.userName
       *
       * because authMiddleware.js only guarantees:
       *
       * req.userId
       * req.userRole
       * req.user
       *
       * Instead, fetch the authenticated user
       * directly from the database.
       */
      const [userRows] =
        await db.promise().query(
          `SELECT
             id,
             name,
             role
           FROM users
           WHERE id = ?`,
          [req.userId]
        );

      if (!userRows.length) {
        return sendError(
          res,
          "Authenticated user not found",
          401
        );
      }

      const currentUser =
        userRows[0];


      /*
       * Convert and sanitize plant data.
       *
       * Vendor ownership now comes from currentUser,
       * which came directly from the database.
       */
      const data =
        mapPlantBody(
          req.body,
          currentUser
        );


      /*
       * Validate price.
       */
      if (
        !Number.isFinite(
          data.price
        ) ||
        data.price < 0
      ) {
        return sendError(
          res,
          "Price must be non-negative",
          400
        );
      }


      /*
       * Validate stock.
       */
      if (
        !Number.isFinite(
          data.stock_quantity
        ) ||
        data.stock_quantity < 0
      ) {
        return sendError(
          res,
          "Stock quantity must be non-negative",
          400
        );
      }


      /*
       * Validate status.
       */
      if (
        !validStatuses.includes(
          data.status
        )
      ) {
        return sendError(
          res,
          "Invalid plant status",
          400
        );
      }


      /*
       * EXTRA SECURITY CHECK
       *
       * A vendor can NEVER submit another
       * vendor's ID.
       */
      if (
        normalizeRole(
          currentUser.role
        ) === "vendor" &&
        Number(data.vendor_id) !==
          Number(currentUser.id)
      ) {
        return sendError(
          res,
          "Vendor ownership could not be verified",
          403
        );
      }


      /*
       * Insert plant.
       *
       * vendor_id and vendor_name for vendors
       * are now controlled by the authenticated
       * database user.
       */
      const [result] =
        await db.promise().query(
          `INSERT INTO plants
           (
             name,
             plant_name,
             scientific_name,
             medicinal_uses,
             description,
             price,
             category,
             stock_quantity,
             seed_available,
             vendor_id,
             vendor_name,
             image_url,
             model_url,
             status
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            data.name,

            data.plant_name,

            data.scientific_name,

            data.medicinal_uses,

            data.description,

            data.price,

            data.category,

            data.stock_quantity,

            data.seed_available,

            data.vendor_id,

            data.vendor_name,

            data.image_url,

            data.model_url,

            data.status,
          ]
        );


      return sendSuccess(
        res,
        "Plant added successfully",
        {
          id: result.insertId,

          vendor_id:
            data.vendor_id,

          vendor_name:
            data.vendor_name,

          status:
            data.status,
        },
        201
      );
    }
  );


/*
 * GET /api/plants/:id
 */
exports.getPlantById =
  asyncHandler(
    async (req, res) => {
      const plantId =
        req.params.id;


      /*
       * Increment popularity first.
       */
      await db.promise().query(
        `UPDATE plants
         SET popularity =
           popularity + 1
         WHERE id = ?`,
        [plantId]
      );


      /*
       * Fetch updated plant.
       */
      const [rows] =
        await db.promise().query(
          `SELECT
             p.*,

             COALESCE(
               AVG(r.rating),
               0
             ) AS average_rating,

             COUNT(r.id)
               AS review_count

           FROM plants p

           LEFT JOIN plant_reviews r
             ON r.plant_id = p.id

           WHERE p.id = ?

           GROUP BY p.id`,
          [plantId]
        );


      if (!rows.length) {
        return sendError(
          res,
          "Plant not found",
          404
        );
      }


      return sendSuccess(
        res,
        "Plant fetched successfully",
        rows[0]
      );
    }
  );


/*
 * PUT /api/plants/:id
 * PUT /api/plants/update/:id
 *
 * Update plant.
 */
exports.updatePlant =
  asyncHandler(
    async (req, res) => {
      const access =
        await assertPlantAccess(
          req.params.id,
          req
        );

      if (access.error) {
        return sendError(
          res,
          access.error,
          access.status
        );
      }

      const existingPlant =
        access.plant;


      /*
       * SECURITY:
       *
       * We intentionally do NOT read vendor_id
       * or vendor_name from req.body here.
       *
       * A vendor cannot transfer ownership.
       */
      const data = {
        name:
          req.body.name ||
          req.body.plant_name ||
          existingPlant.name,

        plant_name:
          req.body.plant_name ||
          req.body.name ||
          existingPlant.plant_name ||
          existingPlant.name,

        scientific_name:
          req.body.scientific_name ||
          existingPlant.scientific_name,

        medicinal_uses:
          req.body.medicinal_uses ??
          existingPlant.medicinal_uses,

        description:
          req.body.description ??
          existingPlant.description,

        price:
          req.body.price !==
          undefined
            ? toPositiveNumber(
                req.body.price,
                0
              )
            : Number(
                existingPlant.price ||
                  0
              ),

        category:
          req.body.category ??
          existingPlant.category,

        stock_quantity:
          req.body.stock_quantity !==
          undefined
            ? toNonNegativeInt(
                req.body.stock_quantity,
                0
              )
            : Number(
                existingPlant.stock_quantity ||
                  0
              ),

        seed_available:
          req.body.seed_available !==
          undefined
            ? (
                req.body.seed_available ===
                  true ||
                req.body.seed_available ===
                  "true" ||
                req.body.seed_available ===
                  1 ||
                req.body.seed_available ===
                  "1"
                  ? 1
                  : 0
              )
            : Number(
                existingPlant.seed_available ||
                  0
              ),

        image_url:
          req.body.image_url ??
          existingPlant.image_url,

        model_url:
          req.body.model_url ??
          existingPlant.model_url,
      };


      /*
       * Validate price.
       */
      if (
        !Number.isFinite(
          data.price
        ) ||
        data.price < 0
      ) {
        return sendError(
          res,
          "Price must be non-negative",
          400
        );
      }


      /*
       * Validate stock.
       */
      if (
        !Number.isFinite(
          data.stock_quantity
        ) ||
        data.stock_quantity < 0
      ) {
        return sendError(
          res,
          "Stock quantity must be non-negative",
          400
        );
      }


      await db.promise().query(
        `UPDATE plants
         SET
           name = ?,
           plant_name = ?,
           scientific_name = ?,
           medicinal_uses = ?,
           description = ?,
           price = ?,
           category = ?,
           stock_quantity = ?,
           seed_available = ?,
           image_url = ?,
           model_url = ?
         WHERE id = ?`,
        [
          data.name,

          data.plant_name,

          data.scientific_name,

          data.medicinal_uses,

          data.description,

          data.price,

          data.category,

          data.stock_quantity,

          data.seed_available,

          data.image_url,

          data.model_url,

          req.params.id,
        ]
      );


      return sendSuccess(
        res,
        "Plant updated successfully"
      );
    }
  );


/*
 * DELETE /api/plants/:id
 */
exports.deletePlant =
  asyncHandler(
    async (req, res) => {
      const access =
        await assertPlantAccess(
          req.params.id,
          req
        );

      if (access.error) {
        return sendError(
          res,
          access.error,
          access.status
        );
      }


      await db.promise().query(
        "DELETE FROM plants WHERE id = ?",
        [req.params.id]
      );


      return sendSuccess(
        res,
        "Plant deleted successfully"
      );
    }
  );


/*
 * PUT /api/plants/:id/status
 *
 * Admin changes plant approval status.
 */
exports.updatePlantStatus =
  asyncHandler(
    async (req, res) => {
      const { status } =
        req.body;


      if (
        !validStatuses.includes(
          status
        )
      ) {
        return sendError(
          res,
          "Invalid plant status",
          400
        );
      }


      const [result] =
        await db.promise().query(
          `UPDATE plants
           SET status = ?
           WHERE id = ?`,
          [
            status,
            req.params.id,
          ]
        );


      if (
        result.affectedRows === 0
      ) {
        return sendError(
          res,
          "Plant not found",
          404
        );
      }


      const [plants] =
        await db.promise().query(
          `SELECT
             vendor_id,
             plant_name,
             name
           FROM plants
           WHERE id = ?`,
          [req.params.id]
        );


      /*
       * Notify the vendor when their plant
       * is approved or rejected.
       */
      if (
        plants[0]?.vendor_id
      ) {
        await db.promise().query(
          `INSERT INTO notifications
           (
             user_id,
             type,
             title,
             message
           )
           VALUES (?, ?, ?, ?)`,
          [
            plants[0].vendor_id,

            status === "approved"
              ? "plant_approved"
              : "plant_rejected",

            `Plant ${status}`,

            `${
              plants[0].plant_name ||
              plants[0].name
            } was ${status}.`,
          ]
        );
      }


      return sendSuccess(
        res,
        "Plant status updated successfully"
      );
    }
  );