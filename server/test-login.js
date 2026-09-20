require('dotenv').config();
const bcrypt = require('bcryptjs');

console.log('=== ENV CHECK ===');
console.log('ADMIN_USERNAME:', process.env.ADMIN_USERNAME);
console.log('ADMIN_PASSWORD_HASH set?', !!process.env.ADMIN_PASSWORD_HASH);
console.log('ADMIN_PASSWORD_HASH:', process.env.ADMIN_PASSWORD_HASH);
console.log('JWT_SECRET set?', !!process.env.JWT_SECRET);

// Test a password against the hash
const testPassword = process.argv[2] || 'admin123';
console.log('\n=== PASSWORD TEST ===');
console.log('Testing password:', testPassword);

if (process.env.ADMIN_PASSWORD_HASH && process.env.ADMIN_PASSWORD_HASH.startsWith('$2')) {
  const match = bcrypt.compareSync(testPassword, process.env.ADMIN_PASSWORD_HASH);
  console.log('bcrypt match:', match);
} else {
  console.log('No valid bcrypt hash in .env');
}