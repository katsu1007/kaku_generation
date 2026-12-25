// Read the actual production embedded engine; do not substitute the standalone copy.
const fs=require('fs');
const html=fs.readFileSync('old/index.html','utf8');
const m=html.match(/const INLINE_ENGINE_B64='([^']+)'/);
if(!m)throw Error('embedded engine not found');
fs.writeFileSync('engine-local.html',Buffer.from(m[1],'base64'));
