import { randomBytes, createHash } from 'node:crypto'
const key = randomBytes(32).toString('hex')
const hash = createHash('sha256').update(key).digest('hex')
console.log('Give this private key to one staff member. Store it in a password manager.\n' + key)
console.log(
  'Add this digest and your studio identifier to STUDIO_KEYS.\n' +
    JSON.stringify({ [hash]: 'studio-1' }),
)
