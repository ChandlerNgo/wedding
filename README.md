# Chandler & Jocelyn's wedding website

- **Change the words, times, hotels or registry:** edit `docs/details.js`. It explains itself.
- **Swap a photo:** change the file name in `tools/make_photos.py`, then run `python tools/make_photos.py`. The full-size originals stay in `photos/` on our computer and are not uploaded.
- **The website** is the `docs` folder, published by GitHub Pages.
- **The guest list, codes and replies** are on the private page (`/admin` on the Worker), never in this repo. Guests need a code to RSVP.
- **RSVPs** are saved by the Cloudflare Worker in `worker`. After changing it, run `npm run deploy` in that folder.

To try everything on your own computer, create `worker/.dev.vars` containing `ADMIN_PASSWORD=anything`, then:

```
cd worker
npm install
npx wrangler d1 migrations apply wedding-rsvps --local
npm run dev
```

In a second window, from the main folder, run `python -m http.server 8080 -d docs` and open http://localhost:8080. The private page is at http://localhost:8787/admin.
