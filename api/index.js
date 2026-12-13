const { app, initialize } = require('../app');

let initialized;

module.exports = async function handler(request, response) {
  initialized ||= initialize();
  await initialized;
  return app(request, response);
};
