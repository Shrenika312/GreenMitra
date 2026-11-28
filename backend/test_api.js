const http = require('http');

const get = (path) => new Promise((resolve, reject) => {
  http.get({ hostname: 'localhost', port: 5000, path, agent: false }, (res) => {
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => resolve({ statusCode: res.statusCode, body }));
  }).on('error', reject);
});

(async () => {
  try {
    const root = await get('/');
    console.log('ROOT STATUS:', root.statusCode);
    console.log('ROOT BODY:', root.body);

    const plants = await get('/api/plants');
    console.log('PLANTS STATUS:', plants.statusCode);
    console.log('PLANTS BODY:', plants.body.substring(0, 500));
  } catch (err) {
    console.error('REQUEST ERROR:', err.message);
  }
})();
