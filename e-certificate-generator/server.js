const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const puppeteer = require('puppeteer');
const csv = require('csv-parser');
const XLSX = require('xlsx');
const QRCode = require('qrcode');
const db = require('./database');
const nodemailer = require('nodemailer');
const archiver = require('archiver');
const session = require('express-session');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// Session Setup
app.use(session({
  secret: 'supersecretkey',
  resave: false,
  saveUninitialized: true
}));

const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'admin123';

// Auth Middleware
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.admin = req.session.admin || null;
  next();
});

function isAuthenticated(req, res, next) {
  if (req.session.admin) return next();
  res.redirect('/admin/login');
}

// ensure upload folder exists
const uploadsDir = path.join(__dirname, 'public', 'uploads');
try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch (e) { }

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${uuidv4()}${ext}`);
  }
});
const upload = multer({ storage });

let browserPromise;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
    });
  }
  return browserPromise;
}

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.ethereal.email',
  port: process.env.SMTP_PORT || 587,
  auth: {
    user: process.env.SMTP_USER || 'user',
    pass: process.env.SMTP_PASS || 'pass'
  }
});

// User Auth Middleware
function isAuthenticatedUser(req, res, next) {
  if (req.session.user) return next();
  res.redirect('/login');
}

// User Routes
app.get('/register', (req, res) => res.render('register', { error: null }));

app.post('/register', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.render('register', { error: 'All fields required' });

  // Check if exists
  db.get('SELECT * FROM users WHERE email = ?', [email], (err, row) => {
    if (err) return res.render('register', { error: 'Database error' });
    if (row) return res.render('register', { error: 'Email already registered' });

    // Create user
    db.run('INSERT INTO users (email, password) VALUES (?, ?)', [email, password], (err) => {
      if (err) return res.render('register', { error: 'Registration failed' });
      res.redirect('/login');
    });
  });
});

app.get('/login', (req, res) => res.render('login', { error: req.query.error || null, action: '/login', title: 'User Login', showRegister: true }));

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  db.get('SELECT * FROM users WHERE email = ? AND password = ?', [email, password], (err, row) => {
    if (err || !row) return res.render('login', { error: 'Invalid credentials' });
    req.session.user = { id: row.id, email: row.email };
    res.redirect('/');
  });
});

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});


// Root Route (User Form) - Protected
app.get('/', isAuthenticatedUser, (req, res) => {
  res.render('form', { user: req.session.user });
});

// Admin Routes
app.get('/admin/login', (req, res) => res.render('login', { error: null })); // Reusing login template for admin? Or prefer separate? 
// Actually admin login was hardcoded in previous steps to render 'login' but layout was simpler. 
// Let's create a separate admin login view or just route admin login to use the same template but different post action?
// For simpler refactor: use the new login template but we need to handle the POST route differently.
// The previous code had `app.get('/admin/login', (req, res) => res.render('login'));`
// I replaced 'login.ejs' with a user-centric one.
// Let's adjust Admin Login GET to pass an error (if any) and maybe a flag?
// Or better: Redirect /admin/login to a specific admin view or just reuse login with a different action.
// The user login form posts to /login.
// The admin login form posts to /admin/login.
// So I need to make the login view dynamic OR just keep them separate.
// Existing admin login implementation was: `res.render('login')`.
// I overwrote `login.ejs`. The new one posts to `/login`.
// Accessing /admin/login will show the new form which posts to /login (user login). This breaks admin login.
// FIX: Update `login.ejs` to accept `action` and `title` variables.

app.get('/admin/login', (req, res) => res.render('login', { error: null, action: '/admin/login', title: 'Admin Login', showRegister: false }));


app.post('/admin/login', (req, res) => {
  if (req.body.password === ADMIN_PASS) {
    req.session.admin = true;
    res.redirect('/admin');
  } else {
    res.send('<script>alert("Invalid Password"); window.location.href="/admin/login";</script>');
  }
});

app.get('/admin/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/admin/login');
});

app.get('/admin', isAuthenticated, (req, res) => {
  db.all('SELECT * FROM certificates ORDER BY created_at DESC', (err, rows) => {
    if (err) return res.status(500).send(err.message);
    const pending = rows.filter(r => r.status === 'pending');
    const issued = rows.filter(r => r.status !== 'pending');
    res.render('admin', { pending, issued });
  });
});

app.post('/admin/approve/:id', isAuthenticated, (req, res) => {
  db.run("UPDATE certificates SET status = 'issued' WHERE id = ?", [req.params.id], (err) => {
    if (err) console.error(err);
    res.redirect('/admin');
  });
});

app.post('/admin/revoke/:id', isAuthenticated, (req, res) => {
  db.run("UPDATE certificates SET status = 'revoked' WHERE id = ?", [req.params.id], (err) => {
    if (err) console.error(err);
    res.redirect('/admin');
  });
});

app.post('/admin/delete/:id', isAuthenticated, (req, res) => {
  db.run("DELETE FROM certificates WHERE id = ?", [req.params.id], (err) => {
    if (err) console.error(err);
    res.redirect('/admin');
  });
});

// 0. Public Verification Page
app.get('/verify/:id', (req, res) => {
  const certId = req.params.id;
  db.get('SELECT * FROM certificates WHERE id = ?', [certId], (err, row) => {
    if (err) {
      console.error(err);
      return res.status(500).send('Database error');
    }
    res.render('verification', { cert: row });
  });
});

// Helper: Generate QR Code
async function generateQRCode(url) {
  return await QRCode.toDataURL(url);
}

// ... (previous code)

// Helper: Generate Certificate Buffer
async function generateCertBuffer(data, type = 'pdf') {
  const { name, course, date, logoData, logoX, logoY, score, position, customText, certId, qrData, signature } = data;

  const html = await new Promise((resolve, reject) => {
    app.render('certificate', {
      name, course, date, logoData, logoX, logoY, score, position, customText, certId, qrData, signature
    }, (err, out) => {
      if (err) return reject(err);
      resolve(out);
    });
  });

  const browser = await getBrowser();
  const page = await (await browser).newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });

  let buffer;
  if (type === 'png') {
    buffer = await page.screenshot({ fullPage: true });
  } else {
    buffer = await page.pdf({ format: 'A4', printBackground: true });
  }
  await page.close();
  return buffer;
}

// ... (previous code)

// 1. Single PDF/PNG Generation
async function processLogo(req) {
  if (!req.file) return null;
  try {
    const filePath = path.join(uploadsDir, req.file.filename);
    const buf = await fs.promises.readFile(filePath);
    const ext = path.extname(req.file.filename).toLowerCase().replace('.', '') || 'png';
    const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch (e) {
    console.warn('Logo processing failed', e);
    return null;
  }
}

app.post('/generate', upload.single('logo'), async (req, res) => {
  try {
    const logoData = await processLogo(req);
    const certId = uuidv4().split('-')[0].toUpperCase();

    // Create DB Record
    const { name, course, date, score, position, customText } = req.body;
    const expiryDate = req.body.expiryDate || '';
    const status = req.body.needsApproval === 'true' ? 'pending' : 'issued';
    const signature = require('crypto').createHmac('sha256', 'secret_key').update(`${name}|${course}|${certId}`).digest('hex');

    // Save to DB
    await new Promise((resolve, reject) => {
      db.run(`INSERT INTO certificates (id, name, course, date, score, position, custom_text, expiry_date, signature, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [certId, name, course, date, score, position, customText, expiryDate, signature, status],
        (err) => {
          if (err) reject(err);
          else resolve();
        });
    });

    const verifyUrl = `${req.protocol}://${req.get('host')}/verify/${certId}`;
    const qrData = await generateQRCode(verifyUrl);

    const data = {
      ...req.body,
      logoData,
      certId,
      qrData,
      signature,
      expiry: expiryDate,
      status
    };

    const format = req.body.format || 'pdf'; // 'pdf' or 'png'
    const buffer = await generateCertBuffer(data, format);

    const safeName = (req.body.name || 'Certificate').replace(/[^a-z0-9_-]/gi, '_');

    if (format === 'png') {
      res.set({
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="certificate-${safeName}.png"`
      });
    } else {
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="certificate-${safeName}.pdf"`
      });
    }
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error generating certificate');
  }
});

// 2. Bulk Generation (ZIP)
app.post('/generate-bulk', upload.fields([{ name: 'logo', maxCount: 1 }, { name: 'csvFile', maxCount: 1 }]), async (req, res) => {
  try {
    const logoData = await processLogo({ ...req, file: req.files.logo ? req.files.logo[0] : null });
    const csvFile = req.files.csvFile ? req.files.csvFile[0] : null;

    if (!csvFile) return res.status(400).send('CSV/Excel file required');

    let rows = [];
    const filePath = path.join(uploadsDir, csvFile.filename);

    if (csvFile.originalname.match(/\.xlsx?$/)) {
      const workbook = XLSX.readFile(filePath);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json(sheet);
    } else {
      rows = await new Promise((resolve) => {
        const results = [];
        fs.createReadStream(filePath)
          .pipe(csv())
          .on('data', (data) => results.push(data))
          .on('end', () => resolve(results));
      });
    }

    const archive = archiver('zip', { zlib: { level: 9 } });
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="certificates.zip"'
    });
    archive.pipe(res);

    for (const row of rows) {
      const certId = uuidv4().split('-')[0].toUpperCase();

      const name = row.Name || row.name || 'Unnamed';
      const course = row.Course || row.course || req.body.course || 'Course';
      const date = row.Date || row.date || req.body.date || new Date().toLocaleDateString();
      const score = row.Score || row.score || '';
      const position = row.Position || row.position || '';
      const customText = req.body.customText || '';
      const expiryDate = row.Expiry || row.expiry || req.body.expiryDate || '';

      const signature = require('crypto').createHmac('sha256', 'secret_key').update(`${name}|${course}|${certId}`).digest('hex');

      // Async DB Insert
      await new Promise((resolve, reject) => {
        db.run(`INSERT INTO certificates (id, name, course, date, score, position, custom_text, expiry_date, signature, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [certId, name, course, date, score, position, customText, expiryDate, signature, row.Email || row.email || null],
          (err) => {
            if (err) console.error(err); // don't fail batch on single db error
            resolve();
          });
      });

      const verifyUrl = `${req.protocol}://${req.get('host')}/verify/${certId}`;
      const qrData = await generateQRCode(verifyUrl);

      const certData = {
        name, course, date, score, position, customText,
        logoData,
        logoX: req.body.logoX,
        logoY: req.body.logoY,
        certId,
        qrData,
        signature,
        expiry: expiryDate
      };

      const buffer = await generateCertBuffer(certData, 'pdf');
      const safeName = certData.name.replace(/[^a-z0-9_-]/gi, '_');
      archive.append(buffer, { name: `${safeName}-${certId}.pdf` });
    }

    await archive.finalize();

  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).send('Error processing bulk generation');
  }
});

// 3. Email Certificate
app.post('/send-email', upload.single('logo'), async (req, res) => {
  try {
    const logoData = await processLogo(req);
    const certId = uuidv4().split('-')[0].toUpperCase();
    const data = { ...req.body, logoData, certId };

    // Validate email
    if (!data.email) return res.status(400).json({ success: false, message: 'Email required' });

    const buffer = await generateCertBuffer(data, 'pdf');

    await transporter.sendMail({
      from: '"Certificate Generator" <no-reply@example.com>',
      to: data.email,
      subject: `Your Certificate: ${data.course}`,
      text: `Dear ${data.name},\n\nPlease find attached your certificate for ${data.course}.\n\nCertificate ID: ${certId}`,
      attachments: [{
        filename: 'certificate.pdf',
        content: buffer
      }]
    });

    res.json({ success: true, message: `Email sent to ${data.email}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to send email' });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server listening on http://localhost:${port}`));

process.on('SIGINT', async () => {
  if (browserPromise) {
    try { (await browserPromise).close(); } catch (e) { }
  }
  process.exit();
});
