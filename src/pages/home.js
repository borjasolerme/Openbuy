import { logOut } from '../auth.js';
import { Button, Card, Subtitle, Title } from '../lib/ui.js';

export function HomePage({ navigate, user }) {
  return Card(
    Title(`Hi, ${user.name}`),
    Subtitle(`You're logged in as ${user.email}.`),
    Button('Log out', {
      variant: 'secondary',
      on: {
        click: () => {
          logOut();
          navigate('/login');
        },
      },
    }),
  );
}
