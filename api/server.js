const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
/* Les images des événements sont envoyées encodées en base64 : limite relevée. */
app.use(express.json({ limit: '10mb' }));
app.use(require('cors')());

const dbPath = process.env.DB_PATH || path.join(__dirname, 'association.db');
const db = new Database(dbPath);


const PORT=process.env.PORT || 3000;
app.listen(PORT,'0.0.0.0',()=>{
  console.log('Server running on port ${PORT}');
})
/* ------------------------------------------------------------------ */
/* Schéma                                                             */
/* ------------------------------------------------------------------ */
db.exec(`
  CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    category TEXT,
    taxId TEXT,
    address TEXT,
    status TEXT DEFAULT 'Actif'
  );

  CREATE TABLE IF NOT EXISTS donors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    type TEXT,
    total REAL DEFAULT 0,
    lastDonation TEXT,
    password TEXT,
    status TEXT DEFAULT 'Actif'
  );

  CREATE TABLE IF NOT EXISTS donations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    donor TEXT NOT NULL,
    type TEXT,
    mode TEXT,
    date TEXT,
    amount REAL DEFAULT 0,
    unit TEXT,
    notes TEXT,
    status TEXT DEFAULT 'En cours'
  );

  CREATE TABLE IF NOT EXISTS beneficiaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT,
    name TEXT NOT NULL,
    phone TEXT,
    city TEXT,
    dependents INTEGER DEFAULT 0,
    aidType TEXT,
    lastAid TEXT,
    status TEXT DEFAULT 'Actif'
  );

  CREATE TABLE IF NOT EXISTS personnel (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    cin TEXT,
    role TEXT,
    phone TEXT,
    status TEXT DEFAULT 'Actif'
  );

  CREATE TABLE IF NOT EXISTS family_distributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family TEXT,
    familyName TEXT,
    type TEXT,
    value TEXT,
    unit TEXT,
    voucher TEXT,
    date TEXT,
    status TEXT DEFAULT 'Remis',
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS vouchers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family TEXT,
    familyName TEXT,
    amount REAL DEFAULT 0,
    usage TEXT,
    issueDate TEXT,
    expiryDate TEXT,
    partner TEXT,
    notes TEXT,
    status TEXT DEFAULT 'Actif',
    validatedAt TEXT,
    validatedBy TEXT
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    startDate TEXT,
    endDate TEXT,
    description TEXT,
    briefDescription TEXT,
    image TEXT
  );
`);

/* Ajoute une colonne si elle n'existe pas (bases déjà créées). */
function ensureColumn(table, column, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((info) => info.name === column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
ensureColumn('donations', 'unit', 'TEXT');
ensureColumn('donations', 'notes', 'TEXT');
ensureColumn('beneficiaries', 'email', 'TEXT');
ensureColumn('beneficiaries', 'password', 'TEXT');
ensureColumn('personnel', 'password', 'TEXT');
ensureColumn('vouchers', 'validatedAt', 'TEXT');
ensureColumn('vouchers', 'validatedBy', 'TEXT');
ensureColumn('events', 'briefDescription', 'TEXT');
ensureColumn('donors', 'password', 'TEXT');
ensureColumn('suppliers', 'password', 'TEXT');

/* Les statistiques s'appuient désormais sur les tables réelles :
   on supprime les anciennes tables de rapport statiques. */
db.exec(`
  DROP TABLE IF EXISTS distributions;
  DROP TABLE IF EXISTS monthly_reports;
  DROP TABLE IF EXISTS donation_type_reports;
`);

/* ------------------------------------------------------------------ */
/* Données de démonstration (insérées uniquement si la table est vide) */
/* ------------------------------------------------------------------ */
function isEmpty(table) {
  return db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total === 0;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */
function toDisplayDate(isoDate) {
  const [year, month, day] = String(isoDate).split('-');
  return year ? `${day}/${month}/${year}` : isoDate;
}

function distributionKey(label) {
  const value = String(label).toLocaleLowerCase('fr');
  if (value.includes('aliment')) return 'food';
  if (value.includes('vêt') || value.includes('vet') || value.includes('habill')) return 'clothing';
  if (value.includes('financ') || value.includes('argent')) return 'financial';
  return 'other';
}

/* Identifiants générés pour chaque bénéficiaire : e-mail + mot de passe. */
function slugifyName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') /* retire les accents */
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

function beneficiaryCredentials(name, phone) {
  const slug = slugifyName(name) || 'beneficiaire';
  return { email: `${slug}@mail.com`, password: String(phone || '').trim() || 'beneficiaire' };
}

/* Ajoute un suffixe numérique si l'e-mail est déjà utilisé. */
function uniqueBeneficiaryEmail(email, ignoreId = null) {
  const taken = (candidate) => {
    const row = ignoreId
      ? db.prepare('SELECT id FROM beneficiaries WHERE lower(email) = ? AND id <> ?').get(candidate.toLowerCase(), ignoreId)
      : db.prepare('SELECT id FROM beneficiaries WHERE lower(email) = ?').get(candidate.toLowerCase());
    return Boolean(row);
  };
  if (!taken(email)) return email;
  const [local, domain] = email.split('@');
  let index = 2;
  while (taken(`${local}${index}@${domain}`)) index += 1;
  return `${local}${index}@${domain}`;
}

/* Complète les identifiants manquants des bénéficiaires déjà en base. */
function backfillBeneficiaryCredentials() {
  const rows = db.prepare('SELECT id, name, phone, email, password FROM beneficiaries').all();
  const update = db.prepare('UPDATE beneficiaries SET email = ?, password = ? WHERE id = ?');
  db.transaction((items) => {
    items.forEach((row) => {
      if (row.email && row.password) return;
      const generated = beneficiaryCredentials(row.name, row.phone);
      update.run(
        row.email || uniqueBeneficiaryEmail(generated.email),
        row.password || generated.password,
        row.id
      );
    });
  })(rows);
}

backfillBeneficiaryCredentials();

/* Complète le mot de passe (téléphone) des membres du personnel déjà en base. */
function backfillPersonnelCredentials() {
  const rows = db.prepare('SELECT id, phone, password FROM personnel').all();
  const update = db.prepare('UPDATE personnel SET password = ? WHERE id = ?');
  db.transaction((items) => {
    items.forEach((row) => {
      if (row.password) return;
      update.run(String(row.phone || '').trim() || 'personnel', row.id);
    });
  })(rows);
}

backfillPersonnelCredentials();

/* Identifiant de connexion d'un fournisseur : e-mail nom@mail.com.
   Le mot de passe est son matricule fiscal (aucune colonne dédiée). */
function supplierEmail(name) {
  const slug = slugifyName(name) || 'fournisseur';
  return `${slug}@mail.com`;
}

/* Ajoute un suffixe numérique si l'e-mail est déjà utilisé. */
function uniqueSupplierEmail(email, ignoreId = null) {
  const taken = (candidate) => {
    const row = ignoreId
      ? db.prepare('SELECT id FROM suppliers WHERE lower(email) = ? AND id <> ?').get(candidate.toLowerCase(), ignoreId)
      : db.prepare('SELECT id FROM suppliers WHERE lower(email) = ?').get(candidate.toLowerCase());
    return Boolean(row);
  };
  if (!taken(email)) return email;
  const [local, domain] = email.split('@');
  let index = 2;
  while (taken(`${local}${index}@${domain}`)) index += 1;
  return `${local}${index}@${domain}`;
}

/* Complète l'e-mail des fournisseurs déjà en base. */
function backfillSupplierCredentials() {
  const rows = db.prepare('SELECT id, name, email FROM suppliers').all();
  const update = db.prepare('UPDATE suppliers SET email = ? WHERE id = ?');
  db.transaction((items) => {
    items.forEach((row) => {
      if (row.email) return;
      update.run(uniqueSupplierEmail(supplierEmail(row.name), row.id), row.id);
    });
  })(rows);
}

backfillSupplierCredentials();

/* Vérifie qu'une valeur unique (CIN, matricule fiscal, email...) n'existe pas déjà.
   Contrôle appliqué à la création uniquement. */
function assertUnique(table, unique, body) {
  unique.forEach(({ column, label }) => {
    const raw = body[column];
    const value = raw === null || raw === undefined ? '' : String(raw).trim();
    if (!value) return;

    const row = db.prepare(`SELECT id FROM ${table} WHERE lower(${column}) = lower(?)`).get(value);

    if (row) {
      const error = new Error(`${label} « ${value} » est déjà utilisé par un autre enregistrement.`);
      error.status = 409;
      throw error;
    }
  });
}

/* Solde de l'association : total des dons reçus moins les bons émis.
   Seuls les dons « Reçu » sont comptabilisés : un don « En cours » n'entre
   dans le solde qu'une fois validé. */
function donationsTotal() {
  return Number(db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM donations WHERE status = 'Reçu'").get().total);
}

function vouchersTotal() {
  return Number(db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM vouchers').get().total);
}

function treasuryBalance() {
  return donationsTotal() - vouchersTotal();
}

/* Refuse la création d'un bon supérieur au solde disponible. */
function assertTreasury(amount) {
  const value = Number(amount) || 0;
  const balance = treasuryBalance();
  if (value > balance) {
    const error = new Error(
      `Solde insuffisant : un bon de ${value} TND dépasse le montant disponible (${balance} TND).`
    );
    error.status = 400;
    throw error;
  }
}

function registerCrud(resource, table, columns, transform = (body) => body, unique = [], validate = null, beforeList = null) {
  app.get(`/api/${resource}`, (req, res, next) => {
    try {
      /* Nettoyage exécuté avant chaque lecture (ex. événements expirés). */
      if (beforeList) beforeList();
      res.json(db.prepare(`SELECT * FROM ${table}`).all());
    } catch (error) {
      next(error);
    }
  });

  app.post(`/api/${resource}`, (req, res, next) => {
    try {
      const body = transform(req.body, null);
      assertUnique(table, unique, body);
      if (validate) validate(body);
      const info = db
        .prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
        .run(...columns.map((column) => body[column] ?? null));
      res.status(201).json(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(info.lastInsertRowid));
    } catch (error) {
      next(error);
    }
  });

  app.put(`/api/${resource}/:id`, (req, res, next) => {
    try {
      const body = transform(req.body, Number(req.params.id));
      db.prepare(`UPDATE ${table} SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`)
        .run(...columns.map((column) => body[column] ?? null), req.params.id);
      res.json(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id));
    } catch (error) {
      next(error);
    }
  });

  app.delete(`/api/${resource}/:id`, (req, res, next) => {
    try {
      db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Ressources                                                         */
/* ------------------------------------------------------------------ */
registerCrud(
  'suppliers',
  'suppliers',
  ['name', 'phone', 'email', 'category', 'taxId', 'address', 'status'],
  (body, id) => {
    /* L'e-mail (unique) sert d'identifiant de connexion : généré si absent. */
    let email = body.email;
    if (id) {
      const existing = db.prepare('SELECT email FROM suppliers WHERE id = ?').get(id);
      if (existing && !email) email = existing.email;
    }
    if (!email) email = uniqueSupplierEmail(supplierEmail(body.name), id || null);
    return { ...body, email };
  },
  [
    { column: 'taxId', label: 'Le matricule fiscal' },
    { column: 'email', label: "L'email" }
  ]
);
registerCrud(
  'donors',
  'donors',
  ['name', 'phone', 'email', 'type', 'total', 'lastDonation', 'status'],
  (body) => body,
  [{ column: 'email', label: "L'email" }]
);
registerCrud('donations', 'donations', ['donor', 'type', 'mode', 'date', 'amount', 'unit', 'notes', 'status']);
registerCrud(
  'personnel',
  'personnel',
  ['name', 'email', 'cin', 'role', 'phone', 'status', 'password'],
  (body, id) => {
    let password = body.password;
    if (!password && id) {
      const existing = db.prepare('SELECT password FROM personnel WHERE id = ?').get(id);
      password = existing ? existing.password : null;
    }
    if (!password) password = String(body.phone || '').trim() || 'personnel';
    return {
      name: body.name,
      email: body.email,
      cin: body.cin,
      role: body.role,
      phone: body.phone,
      status: body.status,
      password
    };
  },
  [{ column: 'cin', label: 'Le CIN' }]
);
registerCrud('family-distributions', 'family_distributions', ['family', 'familyName', 'type', 'value', 'unit', 'voucher', 'date', 'status', 'notes']);
registerCrud(
  'vouchers',
  'vouchers',
  ['family', 'familyName', 'amount', 'usage', 'issueDate', 'expiryDate', 'partner', 'notes', 'status', 'validatedAt', 'validatedBy'],
  (body, id) => {
    /* Validation : on horodate et on mémorise le fournisseur qui a utilisé le bon. */
    let validatedAt = body.validatedAt;
    let validatedBy = body.validatedBy;
    if (id) {
      const existing = db.prepare('SELECT validatedAt, validatedBy FROM vouchers WHERE id = ?').get(id);
      if (existing) {
        if (!validatedAt) validatedAt = existing.validatedAt;
        if (!validatedBy) validatedBy = existing.validatedBy;
      }
    }
    if (body.status === 'Utilisé' && !validatedAt) validatedAt = new Date().toISOString();
    if (body.status !== 'Utilisé') {
      validatedAt = null;
      validatedBy = null;
    }
    return { ...body, validatedAt, validatedBy };
  },
  [],
  (body) => assertTreasury(body.amount)
);

registerCrud(
  'beneficiaries',
  'beneficiaries',
  ['reference', 'name', 'phone', 'city', 'dependents', 'aidType', 'lastAid', 'status', 'email', 'password'],
  (body, id) => {
    let reference = body.reference;
    let email = body.email;
    let password = body.password;

    /* Mise à jour : on conserve les identifiants déjà générés. */
    if (id) {
      const existing = db.prepare('SELECT reference, email, password FROM beneficiaries WHERE id = ?').get(id);
      if (existing) {
        if (!reference) reference = existing.reference;
        if (!email) email = existing.email;
        if (!password) password = existing.password;
      }
    }

    if (!reference) {
      const used = db.prepare("SELECT reference FROM beneficiaries WHERE reference LIKE 'FAM-%'").all();
      const max = used.reduce((highest, row) => {
        const suffix = Number(String(row.reference).replace(/[^0-9]/g, ''));
        return Number.isFinite(suffix) ? Math.max(highest, suffix) : highest;
      }, 0);
      reference = `FAM-${String(max + 1).padStart(3, '0')}`;
    }

    /* Nouveau bénéficiaire : e-mail = nom normalisé + @mail.com, mot de passe = téléphone. */
    if (!email || !password) {
      const generated = beneficiaryCredentials(body.name, body.phone);
      if (!email) email = uniqueBeneficiaryEmail(generated.email, id || null);
      if (!password) password = generated.password;
    }

    return {
      reference,
      name: body.name,
      phone: body.phone,
      city: body.city,
      dependents: body.dependents,
      aidType: body.aidType,
      lastAid: body.lastAid,
      status: body.status,
      email,
      password
    };
  }
);

/* Les événements dont la date de fin est dépassée sont supprimés
   automatiquement (au démarrage puis à chaque lecture de la liste). */
function purgePastEvents() {
  db.prepare(
    "DELETE FROM events WHERE endDate IS NOT NULL AND endDate <> '' AND date(endDate) < date('now')"
  ).run();
}

registerCrud(
  'events',
  'events',
  ['title', 'startDate', 'endDate', 'description', 'briefDescription', 'image'],
  (body) => body,
  [],
  null,
  purgePastEvents
);
purgePastEvents();

/* ------------------------------------------------------------------ */
/* Connexion                                                          */
/* ------------------------------------------------------------------ */
const ADMIN_EMAIL = 'admin@gmail.com';
const ADMIN_PASSWORD = 'Admin';

/* Compare deux mots de passe en ignorant les espaces (téléphone saisi avec espaces). */
function samePassword(provided, stored) {
  const normalize = (value) => String(value ?? '').replace(/\s+/g, '').toLowerCase();
  return Boolean(stored) && normalize(provided) === normalize(stored);
}

app.post('/api/login', (req, res, next) => {
  try {
    const email = String((req.body && req.body.email) || '').trim().toLowerCase();
    const password = String((req.body && req.body.password) || '');

    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      return res.json({ role: 'admin', email, name: 'Administrateur' });
    }

    const beneficiary = db.prepare('SELECT * FROM beneficiaries WHERE lower(email) = ?').get(email);
    if (beneficiary && samePassword(password, beneficiary.password)) {
      if (beneficiary.status === 'Inactif') {
        return res.status(403).json({ error: 'Ce compte a été désactivé.' });
      }
      return res.json({
        role: 'beneficiaire',
        id: beneficiary.id,
        email: beneficiary.email,
        name: beneficiary.name,
        reference: beneficiary.reference
      });
    }

    const member = db.prepare('SELECT * FROM personnel WHERE lower(email) = ?').get(email);
    if (member && samePassword(password, member.password)) {
      if (member.status === 'Désactivé') {
        return res.status(403).json({ error: 'Ce compte personnel est désactivé.' });
      }
      return res.json({
        role: 'personnel',
        id: member.id,
        email: member.email,
        name: member.name,
        personnelRole: member.role
      });
    }

    /* Fournisseur : e-mail unique (nom@mail.com) + mot de passe = matricule fiscal. */
    const supplier = db.prepare('SELECT * FROM suppliers WHERE lower(email) = ?').get(email);
    const supplierPassword = supplier && supplier.password ? supplier.password : supplier && supplier.taxId;
    if (supplier && samePassword(password, supplierPassword)) {
      if (supplier.status === 'Désactivé') {
        return res.status(403).json({ error: 'Ce compte fournisseur est désactivé.' });
      }
      return res.json({
        role: 'fournisseur',
        id: supplier.id,
        email: supplier.email,
        name: supplier.name,
        taxId: supplier.taxId
      });
    }

    /* Donateur : e-mail + mot de passe (numéro de téléphone par défaut). */
    const donor = db.prepare('SELECT * FROM donors WHERE lower(email) = ?').get(email);
    const donorPassword = donor && donor.password ? donor.password : donor && donor.phone;
    if (donor && samePassword(password, donorPassword)) {
      if (String(donor.status || '').toLowerCase() === 'inactif') {
        return res.status(403).json({ error: 'Ce compte a été désactivé.' });
      }
      return res.json({
        role: 'donateur',
        id: donor.id,
        email: donor.email,
        name: donor.name
      });
    }

    res.status(401).json({ error: 'Adresse e-mail ou mot de passe incorrect.' });
  } catch (error) {
    next(error);
  }
});

/* Changement de mot de passe du donateur (libre-service). */
app.put('/api/donors/:id/password', (req, res, next) => {
  try {
    const donor = db.prepare('SELECT * FROM donors WHERE id = ?').get(req.params.id);
    if (!donor) {
      return res.status(404).json({ error: 'Donateur introuvable.' });
    }

    const current = String((req.body && req.body.currentPassword) || '');
    const nextPassword = String((req.body && req.body.newPassword) || '').trim();
    const stored = donor.password || donor.phone;

    if (!samePassword(current, stored)) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
    }
    if (nextPassword.length < 4) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 4 caractères.' });
    }

    db.prepare('UPDATE donors SET password = ? WHERE id = ?').run(nextPassword, donor.id);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

/* Désactivation du compte donateur (libre-service). */
app.put('/api/donors/:id/deactivate', (req, res, next) => {
  try {
    const donor = db.prepare('SELECT id FROM donors WHERE id = ?').get(req.params.id);
    if (!donor) {
      return res.status(404).json({ error: 'Donateur introuvable.' });
    }

    db.prepare("UPDATE donors SET status = 'Inactif' WHERE id = ?").run(donor.id);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

/* Changement de mot de passe du personnel (libre-service). */
app.put('/api/personnel/:id/password', (req, res, next) => {
  try {
    const member = db.prepare('SELECT * FROM personnel WHERE id = ?').get(req.params.id);
    if (!member) {
      return res.status(404).json({ error: 'Membre du personnel introuvable.' });
    }

    const current = String((req.body && req.body.currentPassword) || '');
    const nextPassword = String((req.body && req.body.newPassword) || '').trim();

    if (!samePassword(current, member.password)) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
    }
    if (nextPassword.length < 4) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 4 caractères.' });
    }

    db.prepare('UPDATE personnel SET password = ? WHERE id = ?').run(nextPassword, member.id);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

/* Changement de mot de passe du bénéficiaire (libre-service). */
app.put('/api/beneficiaries/:id/password', (req, res, next) => {
  try {
    const beneficiary = db.prepare('SELECT * FROM beneficiaries WHERE id = ?').get(req.params.id);
    if (!beneficiary) {
      return res.status(404).json({ error: 'Bénéficiaire introuvable.' });
    }

    const current = String((req.body && req.body.currentPassword) || '');
    const nextPassword = String((req.body && req.body.newPassword) || '').trim();

    if (!samePassword(current, beneficiary.password)) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
    }
    if (nextPassword.length < 4) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 4 caractères.' });
    }

    db.prepare('UPDATE beneficiaries SET password = ? WHERE id = ?').run(nextPassword, beneficiary.id);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

/* Désactivation du compte par le bénéficiaire lui-même (statut « Inactif »). */
app.put('/api/beneficiaries/:id/deactivate', (req, res, next) => {
  try {
    const beneficiary = db.prepare('SELECT id FROM beneficiaries WHERE id = ?').get(req.params.id);
    if (!beneficiary) {
      return res.status(404).json({ error: 'Bénéficiaire introuvable.' });
    }
    db.prepare("UPDATE beneficiaries SET status = 'Inactif' WHERE id = ?").run(beneficiary.id);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

/* Changement de mot de passe du fournisseur (libre-service). */
app.put('/api/suppliers/:id/password', (req, res, next) => {
  try {
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    if (!supplier) {
      return res.status(404).json({ error: 'Fournisseur introuvable.' });
    }

    const current = String((req.body && req.body.currentPassword) || '');
    const nextPassword = String((req.body && req.body.newPassword) || '').trim();
    const stored = supplier.password || supplier.taxId;

    if (!samePassword(current, stored)) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
    }
    if (nextPassword.length < 4) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 4 caractères.' });
    }

    db.prepare('UPDATE suppliers SET password = ? WHERE id = ?').run(nextPassword, supplier.id);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

/* ------------------------------------------------------------------ */
/* Statistiques                                                       */
/* ------------------------------------------------------------------ */
app.get('/api/donations/stats', (req, res, next) => {
  try {
    const rows = db.prepare('SELECT status, amount FROM donations').all();
    res.json({
      total: rows.length,
      validated: rows.filter((row) => row.status === 'Reçu').length,
      pending: rows.filter((row) => row.status === 'En cours').length,
      amountTotal: rows.reduce((sum, row) => sum + Number(row.amount || 0), 0)
    });
  } catch (error) {
    next(error);
  }
});

/* Montant total disponible : dons encaissés moins bons émis. */
app.get('/api/treasury', (req, res, next) => {
  try {
    const income = donationsTotal();
    const spent = vouchersTotal();
    res.json({ balance: income - spent, donationsTotal: income, vouchersTotal: spent });
  } catch (error) {
    next(error);
  }
});

app.get('/api/dashboard', (req, res, next) => {
  try {
    const families = db.prepare('SELECT COUNT(DISTINCT reference) AS total FROM beneficiaries WHERE reference IS NOT NULL').get().total;
    const donations = db.prepare('SELECT COUNT(*) AS total FROM donations').get().total;
    const vouchers = db.prepare("SELECT COUNT(*) AS total FROM vouchers WHERE status = 'Utilisé'").get().total;
    res.json({ families, donations, vouchers });
  } catch (error) {
    next(error);
  }
});

const categoryKeys = ['financial', 'food', 'clothing', 'other'];

/* Retourne { year, month } pour une date ISO (yyyy-mm-dd), sinon null. */
function dateParts(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})/);
  return match ? { year: Number(match[1]), month: Number(match[2]) } : null;
}

app.get('/api/statistics', (req, res, next) => {
  try {
    const donations = db.prepare('SELECT * FROM donations').all();
    const distributions = db.prepare('SELECT * FROM family_distributions').all();
    const vouchers = db.prepare('SELECT * FROM vouchers').all();

    const years = new Set();
    [...donations, ...distributions].forEach((row) => {
      const parts = dateParts(row.date);
      if (parts) years.add(parts.year);
    });
    vouchers.forEach((row) => {
      const parts = dateParts(row.issueDate);
      if (parts) years.add(parts.year);
    });

    const months = Array.from({ length: 12 }, (_, index) => index + 1);
    const inMonth = (value, year, month) => {
      const parts = dateParts(value);
      return Boolean(parts) && parts.year === year && parts.month === month;
    };
    const inYear = (value, year) => {
      const parts = dateParts(value);
      return Boolean(parts) && parts.year === year;
    };

    const report = {};
    for (const year of [...years].sort()) {
      /* Familles aidées par mois : familles distinctes ayant reçu une distribution. */
      const monthly = months.map((month) => new Set(
        distributions.filter((row) => inMonth(row.date, year, month)).map((row) => row.family)
      ).size);
      const vouchersByMonth = months.map((month) => vouchers.filter((row) => inMonth(row.issueDate, year, month)).length);
      const aidByMonth = months.map((month) => distributions.filter((row) => inMonth(row.date, year, month)).length);

      const categoriesByMonth = {};
      for (const key of categoryKeys) {
        categoriesByMonth[key] = months.map((month) => donations
          .filter((row) => inMonth(row.date, year, month) && distributionKey(row.type) === key).length);
      }

      report[year] = {
        families: monthly.reduce((sum, value) => sum + value, 0),
        donations: donations.filter((row) => inYear(row.date, year)).length,
        vouchers: vouchers.filter((row) => inYear(row.issueDate, year)).length,
        aid: aidByMonth.reduce((sum, value) => sum + value, 0),
        monthly,
        vouchersByMonth,
        aidByMonth,
        categoriesByMonth,
        distributions: distributions
          .filter((row) => inYear(row.date, year))
          .map((row) => ({
            date: toDisplayDate(row.date),
            type: row.type,
            key: distributionKey(row.type),
            families: 1,
            status: row.status
          }))
      };
    }
    res.json(report);
  } catch (error) {
    next(error);
  }
});

/* ------------------------------------------------------------------ */
/* Frontend statique                                                  */
/* ------------------------------------------------------------------ */
const frontendRoot = path.join(__dirname, '..');
app.use('/table_de_bord', express.static(path.join(frontendRoot, 'table_de_bord')));
app.use('/personnel', express.static(path.join(frontendRoot, 'personnel')));
app.use('/beneficiaire', express.static(path.join(frontendRoot, 'beneficiaire')));
app.use('/fournisseur', express.static(path.join(frontendRoot, 'fournisseur')));
app.use('/donateur', express.static(path.join(frontendRoot, 'donateur')));
app.use('/login', express.static(path.join(frontendRoot, 'login')));
app.get('/', (req, res) => res.redirect('/login/index.html'));
app.get(['/table_de_bord', '/table_de_bord/'], (req, res) => res.redirect('/table_de_bord/table_de_bord.html'));
app.get(['/personnel', '/personnel/'], (req, res) => res.redirect('/personnel/index.html'));
app.get(['/beneficiaire', '/beneficiaire/'], (req, res) => res.redirect('/beneficiaire/beneficiaire-accueil.html'));
app.get(['/fournisseur', '/fournisseur/'], (req, res) => res.redirect('/fournisseur/validation.html'));
app.get(['/donateur', '/donateur/'], (req, res) => res.redirect('/donateur/accueil.html'));

app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: error.message });
});

