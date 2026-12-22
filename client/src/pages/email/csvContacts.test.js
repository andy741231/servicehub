import { describe, expect, it } from 'vitest';
import { csvContacts } from './csvContacts';

describe('csvContacts', () => {
  it('finds the columns however their headings are written, and leaves the others out', () => {
    const row = { 'First Name': ' Ann ', 'E-mail Address': ' ann@example.com ', Phone: '555-0100', last_name: 'Lee' };
    expect(csvContacts([row])).toEqual({ hasEmailColumn: true, contacts: [{ email: 'ann@example.com', firstName: 'Ann', lastName: 'Lee' }] });
    expect(csvContacts([{ '\ufeffemail': 'b@example.com' }]).contacts).toEqual([{ email: 'b@example.com' }]);
    expect(csvContacts([{ 'E-mail 1 - Value': 'c@example.com' }]).contacts).toEqual([{ email: 'c@example.com' }]);
  });

  it('skips rows without an email address', () => {
    expect(csvContacts([{ Email: 'a@example.com' }, { Email: '' }, { Email: 'n/a' }, {}]).contacts).toEqual([{ email: 'a@example.com' }]);
  });

  it('says when there is no email column', () => {
    expect(csvContacts([{ Name: 'Ann' }])).toEqual({ contacts: [], hasEmailColumn: false });
    expect(csvContacts([])).toEqual({ contacts: [], hasEmailColumn: false });
  });
});
