// Use exactly the same engine source for the offline release and the tests.
// In Planck 1.5.1 FrictionJoint aliases its old linear impulse before an
// in-place add. The resulting delta is always zero, delaying friction until
// the next warm start (and kicking a stopped body backwards). Keep a copy
// just as Box2D does. Leave the upstream distribution and licence intact.
const { readFileSync } = require('node:fs');
const source = readFileSync(require.resolve('./assets/planck.min.js'), 'utf8');
const alias = 'oldImpulse=this.m_linearImpulse;this.m_linearImpulse.add(impulse)';
if (source.split(alias).length !== 2) throw new Error('Review FrictionJoint after upgrading Planck');
module.exports = source.replace(alias, 'oldImpulse=this.m_linearImpulse.clone();this.m_linearImpulse.add(impulse)');
