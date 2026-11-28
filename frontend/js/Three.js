let scene, camera, renderer, model;

function load3DModel() {
    const container = document.getElementById("canvasContainer");

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, container.clientWidth / 400, 0.1, 1000);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, 400);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const light = new THREE.HemisphereLight(0xffffff, 0x444444);
    scene.add(light);

    const loader = new THREE.GLTFLoader();

    loader.load("models/tulsi.glb", function(gltf) {
        model = gltf.scene;
        scene.add(model);
    });

    camera.position.z = 5;

    function animate() {
        requestAnimationFrame(animate);
        if (model) model.rotation.y += 0.01;
        renderer.render(scene, camera);
    }

    animate();
}