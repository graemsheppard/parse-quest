// electron-builder hook: the app has no dependencies of its own (the server is bundled into one file), so skip the
// "install production dependencies" step. Left on, it runs yarn inside this workspace and rewrites the repo's yarn.lock.
module.exports = async function beforeBuild() {
  return false
}
