import { signInWithPassword } from '../config/passwordSignIn';
import { supabaseAnon } from '../config/supabase';

const credentials = { email: 'a@ku.edu.np', password: 'x' };
const answer = (status: number) =>
  jest
    .spyOn(supabaseAnon.auth, 'signInWithPassword')
    .mockResolvedValue({ data: { user: null, session: null }, error: { status, message: 'm' } } as never);

describe('password check', () => {
  it.each([429, 500, 503, 0])('reports status %s as temporarily unavailable', async (status) => {
    answer(status);
    await expect(signInWithPassword(credentials)).rejects.toMatchObject({ statusCode: 503 });
  });

  it('leaves a wrong password to the caller', async () => {
    answer(400);
    await expect(signInWithPassword(credentials)).resolves.toMatchObject({ error: { status: 400 } });
  });
});
