// Entry point for Vercel projects set to a Node server preset; also lets you run it
// locally: `node index.js` serves on PORT (default 3000).
const handler = require("./api/proxy.js");
module.exports = handler;
if (require.main === module) require("http").createServer(handler).listen(process.env.PORT || 3000);
