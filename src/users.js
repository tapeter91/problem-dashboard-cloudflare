export function parseUsers(value) {
  const users = JSON.parse(value);
  if (!users || typeof users !== 'object' || Array.isArray(users)) {
    throw new Error('Expected an object keyed by username.');
  }

  const accounts = Object.entries(users);
  if (accounts.length === 0 || accounts.some(([name, account]) => (
    !/^[a-zA-Z0-9._-]+$/.test(name) ||
    typeof account?.password !== 'string' || account.password.length === 0 ||
    !['admin', 'read'].includes(account.role)
  ))) {
    throw new Error('Each dashboard account needs a username, password, and an admin or read role.');
  }

  return users;
}
