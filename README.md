# Wawerski Killer

## Lokalnie (laptop + Wi-Fi)

    npm install
    npm run party

- Panel organizatora: http://localhost:3000/admin
- Goście skanują kod QR z panelu (telefony w tym samym Wi-Fi co laptop).
- Windows zapyta o zaporę – zezwól dla sieci prywatnych.
- Stan gry zapisuje się w data/game.json.

## Vercel

1. Wypchnij repo na GitHuba, na vercel.com: Add New → Project → wybierz repo → Deploy.
2. W projekcie: Storage → Upstash (Redis) → utwórz bazę i podłącz do projektu.
3. Settings → Environment Variables: dodaj ADMIN_PIN.
4. Deployments → Redeploy.
5. Panel organizatora: https://twoja-domena.vercel.app/admin

Gdy są ustawione zmienne Upstash (KV_REST_API_URL / UPSTASH_REDIS_REST_URL), stan gry trzymany jest w Redisie, w przeciwnym razie w pliku.

PIN admina: zmienna ADMIN_PIN (domyślnie „killer”).
