// Contacts from the rows of a CSV file. Columns are found by their heading,
// however it is written: "Email", "E-mail address", "first_name"…
const HEADINGS = {
  email: ['email', 'emailaddress', 'emailvalue', 'mail'],
  firstName: ['firstname', 'first', 'givenname'],
  lastName: ['lastname', 'last', 'surname', 'familyname'],
};
const plain = (heading) => heading.toLowerCase().replace(/[^a-z]/g, '');

export function csvContacts(rows) {
  const headings = Object.keys(rows[0] || {});
  const columns = Object.entries(HEADINGS)
    .map(([field, names]) => [field, headings.find((heading) => names.includes(plain(heading)))])
    .filter(([, heading]) => heading);
  if (!columns.some(([field]) => field === 'email')) return { contacts: [], hasEmailColumn: false };
  const contacts = rows
    .map((row) => Object.fromEntries(columns.map(([field, heading]) => [field, String(row[heading] ?? '').trim()])))
    .filter((contact) => contact.email.includes('@'));
  return { contacts, hasEmailColumn: true };
}
