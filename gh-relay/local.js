// Runs the relay locally (not used by Vercel, which runs api/proxy.js):
// `node local.js` serves on PORT (default 3000).
const handler = require("./api/proxy.js");
module.exports = handler;
if (require.main === module) require("http").createServer(handler).listen(process.env.PORT || 3000);
