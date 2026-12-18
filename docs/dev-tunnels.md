# Oikio με ένα Dev Tunnel URL

Το Angular στη θύρα 4200 προωθεί τα `/api/...` και `/uploads/...` στο τοπικό Spring Boot στη θύρα 8080. Ο browser χρησιμοποιεί μόνο το HTTPS origin του tunnel, μαζί με το JWT του Oikio. Η βάση και το MailDev παραμένουν τοπικά.

## Backend

Χρησιμοποίησε τα Spring profiles **`dev,tunnel`**. Το `dev` διατηρεί τη συνηθισμένη τοπική βάση και το SMTP. Το `tunnel` προσθέτει μόνο τις ρυθμίσεις URL, CORS και reverse proxy.

Αποθήκευσε το δικό σου URL στο αγνοημένο αρχείο `local-private/dev-tunnel.properties`:

```properties
OIKIO_TUNNEL_URL=https://YOUR-TUNNEL-4200.euw.devtunnels.ms
```

Από τον φάκελο του backend:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-dev-tunnel.ps1
```

Εναλλακτικά, στο IntelliJ βάλε **Active profiles: `dev,tunnel`** και κάνε restart. Επειδή το properties file εισάγεται από το profile, δεν χρειάζεται να περάσεις επιπλέον JVM arguments.

Μπορείς επίσης να δώσεις τη διεύθυνση ρητά:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-dev-tunnel.ps1 -TunnelUrl https://YOUR-TUNNEL-4200.euw.devtunnels.ms
```

Μην ξεκινήσεις δεύτερο backend ενώ η θύρα 8080 χρησιμοποιείται ήδη. Η εντολή χρησιμοποιεί εγκατεστημένο Maven ή, αν λείπει, το Maven Wrapper του repository.

## Frontend

Αποθήκευσε τη διεύθυνση στο αγνοημένο `.devtunnel/settings.json`:

```json
{ "url": "https://YOUR-TUNNEL-4200.euw.devtunnels.ms" }
```

Σταμάτησε το προηγούμενο `ng serve` και εκτέλεσε:

```powershell
npm run start:tunnel
```

Το script επιλέγει το configuration `devtunnel`, επιτρέπει το συγκεκριμένο hostname και ρυθμίζει το live reload για το εξωτερικό HTTPS URL. Δεν ενεργοποιεί γενικό `disable-host-check` και δεν αλλάζει το `npm start` ή το production configuration.

Για ρητή διεύθυνση χωρίς αλλαγή στο settings file:

```powershell
npm run start:tunnel -- -TunnelUrl https://YOUR-TUNNEL-4200.euw.devtunnels.ms
```

## Tunnel και έλεγχος

- Κράτησε ενεργό το ήδη υπάρχον Dev Tunnel για τη θύρα **4200**. Δεν χρειάζεται δεύτερο tunnel για την 8080.
- Άνοιξε το URL και ολοκλήρωσε το Microsoft/GitHub login του tunnel, αν ζητηθεί. Αυτό είναι ξεχωριστό από το login στο Oikio.
- Στο Network τα αιτήματα πρέπει να είναι `https://YOUR-TUNNEL.../api/v1/...`, όχι `http://localhost:8080/...`.
- Τα `/api/v1` **δεν αφαιρούνται** από το proxy. Η έκδοση API προστίθεται ήδη από το Spring `ApiVersionConfig`.
- Τα links ενεργοποίησης λογαριασμού, επαναφοράς κωδικού και επιστροφής από τη ροή συνδρομών χρησιμοποιούν το ίδιο tunnel origin.
- Αν αλλάξει το tunnel URL, ενημέρωσε τα δύο τοπικά settings files και κάνε restart frontend/backend.
- Για επιστροφή στο συνηθισμένο περιβάλλον, ξεκίνα backend μόνο με `dev` και frontend με `npm start`.

Το tunnel διατηρεί τη δική του ρύθμιση πρόσβασης· αυτά τα scripts δεν το κάνουν δημόσιο. Τα webhooks Viva/PayPal χρειάζονται πρόσβαση χωρίς διαδραστικό Microsoft/GitHub login και απαιτούν ξεχωριστή ρύθμιση όταν ξεκινήσουν οι sandbox δοκιμές.
