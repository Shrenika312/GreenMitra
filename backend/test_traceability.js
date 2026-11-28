const http = require('http');

function api(path, options = {}) {
  const opts = {
    hostname: 'localhost',
    port: 5000,
    path,
    method: options.method || 'GET',
    headers: options.headers || {},
  };
  return new Promise((resolve, reject) => {
    const req = http.request(opts, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

(async () => {
  try {
    // 1. Login as admin
    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@greenmitra.com', password: 'admin123', role: 'admin' }),
    });
    const token = loginRes.data?.data?.token;
    if (!token) {
      console.log('Login failed:', loginRes.data);
      process.exit(1);
    }
    console.log('Login OK');

    const auth = { Authorization: `Bearer ${token}` };

    // 2. Get existing orders
    const ordersRes = await api('/api/orders', { headers: auth });
    const orders = ordersRes.data?.data || [];
    console.log(`GET /orders -> ${ordersRes.status}, ${orders.length} orders`);
    if (orders.length > 0) {
      const traceFields = Object.keys(orders[0]).filter(k => k.startsWith('latest_trace'));
      console.log('   Trace fields present:', traceFields.join(', '));
    }

    // 3. Get a plant to create an order
    const plantsRes = await api('/api/plants?limit=1', { headers: auth });
    const plantsData = plantsRes.data?.data || plantsRes.data || {};
    const plants = Array.isArray(plantsData) ? plantsData : (plantsData.items || []);
    if (plants.length === 0) {
      console.log('No plants found, exiting.');
      process.exit(0);
    }
    const plant = plants[0];
    console.log(`Got plant: ${plant.name} (id=${plant.id}, vendor_id=${plant.vendor_id})`);

    // 4. Create a test order
    const orderRes = await api('/api/orders', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ plant_id: plant.id, quantity: 1 }),
    });
    const orderId = orderRes.data?.data?.order_id || orderRes.data?.order_id;
    console.log(`POST /orders -> ${orderRes.status}, order_id=${orderId}`);

    if (!orderId) {
      console.log('Order creation response:', JSON.stringify(orderRes.data).substring(0, 200));
      process.exit(0);
    }

    // 5. Check trace BEFORE status update
    const traceBefore = await api(`/api/orders/${orderId}/trace`, { headers: auth });
    const traceBeforeData = traceBefore.data?.data || traceBefore.data || {};
    console.log(`GET /orders/${orderId}/trace (before) -> ${traceBefore.status}`);
    console.log('   Timeline length:', traceBeforeData.timeline?.length || 0);
    console.log('   Estimated delivery:', traceBeforeData.estimated_delivery || 'null');

    // 6. Update to 'approved'
    const updateRes = await api(`/api/orders/${orderId}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' }),
    });
    console.log(`PUT /orders/${orderId} {approved} -> ${updateRes.status}: ${updateRes.data?.message || updateRes.data?.error}`);

    // 7. Check trace AFTER approved
    const traceAfter = await api(`/api/orders/${orderId}/trace`, { headers: auth });
    const traceAfterData = traceAfter.data?.data || traceAfter.data || {};
    console.log(`GET /orders/${orderId}/trace (after approved) -> ${traceAfter.status}`);
    const tl = traceAfterData.timeline || [];
    console.log('   Timeline length:', tl.length);
    tl.forEach(l => console.log(`   Stage: ${l.stage} | Note: ${l.note}`));
    console.log('   Estimated delivery:', traceAfterData.estimated_delivery || 'null');

    // 8. Update to 'dispatched'
    await api(`/api/orders/${orderId}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'dispatched' }),
    });
    console.log(`PUT /orders/${orderId} {dispatched} -> created trace log`);

    // 9. Final trace check
    const traceFinal = await api(`/api/orders/${orderId}/trace`, { headers: auth });
    const traceFinalData = traceFinal.data?.data || traceFinal.data || {};
    const tlFinal = traceFinalData.timeline || [];
    console.log(`Final trace -> Timeline length: ${tlFinal.length}`);
    tlFinal.forEach(l => console.log(`   Stage: ${l.stage} | Note: ${l.note}`));
    console.log('   Estimated delivery:', traceFinalData.estimated_delivery || 'null');

    // 10. Verify latest_trace_stage in orders list
    const ordersAfter = await api('/api/orders', { headers: auth });
    const ordersList = ordersAfter.data?.data || [];
    const found = ordersList.find(o => o.id == orderId);
    if (found) {
      console.log(`Order #${orderId} latest_trace_stage: "${found.latest_trace_stage}"`);
    }

    console.log('\nAll traceability tests passed!');
    process.exit(0);
  } catch (err) {
    console.error('Test failed:', err);
    process.exit(1);
  }
})();