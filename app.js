
require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const mongoose = require('mongoose');
const morgan = require('morgan');

const shopRoutes = require('./routes/shop');
const cartRoutes = require('./routes/cart');
const orderRoutes = require('./routes/orders');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const Product = require('./models/Product');

const app = express();
const MONGODB_URI = process.env.MONGODB_URI;
const SESSION_SECRET = process.env.SESSION_SECRET;
const PORT = Number(process.env.PORT || 3000);

if (!MONGODB_URI) {
  console.error('Missing MONGODB_URI environment variable.');
  process.exit(1);
}

if (!SESSION_SECRET) {
  console.error('Missing SESSION_SECRET environment variable.');
  process.exit(1);
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(morgan('dev'));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

function configureApp() {
  const store = MongoStore.create({
    client: mongoose.connection.getClient(),
    dbName: mongoose.connection.name,
    collectionName: 'sessions'
  });
  store.on('error', (error) => console.error('Session store error:', error));

  app.use(session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7, httpOnly: true, sameSite: 'lax' }
  }));

  app.use((req, res, next) => {
    res.locals.isAuthenticated = Boolean(req.session.user);
    res.locals.currentUser = req.session.user || null;
    res.locals.isAdmin = req.session.user?.role === 'admin';
    res.locals.cartCount = (req.session.cart || []).reduce((sum, item) => sum + item.quantity, 0);
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
    next();
  });

  app.use('/', shopRoutes);
  app.use('/cart', cartRoutes);
  app.use('/orders', orderRoutes);
  app.use('/auth', authRoutes);
  app.use('/admin', adminRoutes);

  app.use((req, res) => res.status(404).render('404', { pageTitle: 'Page not found' }));
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).render('500', { pageTitle: 'Something went wrong' });
  });
}

async function seedProducts() {
  const count = await Product.countDocuments();
  if (count > 0) return;
  await Product.insertMany([
    { title: 'Rose & Oud', slug: 'rose-oud', description: 'A refined floral soap with a warm, woody finish. A thoughtful addition to a luxury gift box.', price: 160, stock: 20, category: 'Signature Soaps', weight: '100 g', image: '/images/soap-rose.svg', featured: true },
    { title: 'Amber Luxury', slug: 'amber-luxury', description: 'A warm, elegant fragrance presented in a minimal, premium style.', price: 180, stock: 15, category: 'Signature Soaps', weight: '100 g', image: '/images/soap-amber.svg', featured: true },
    { title: 'Olive Botanicals', slug: 'olive-botanicals', description: 'A botanical-inspired bar with a calm, natural look and feel.', price: 140, stock: 25, category: 'Botanical', weight: '100 g', image: '/images/soap-olive.svg', featured: true },
    { title: 'Vanilla Silk', slug: 'vanilla-silk', description: 'A soft, comforting scent in a beautiful everyday luxury bar.', price: 150, stock: 18, category: 'Signature Soaps', weight: '100 g', image: '/images/soap-vanilla.svg', featured: false },
    { title: 'The Gift Set', slug: 'the-gift-set', description: 'A curated gift set for birthdays, thank-yous, and special moments.', price: 620, stock: 10, category: 'Gift Sets', weight: '3 bars', image: '/images/gift-box.svg', featured: true }
  ]);
  console.log('Sample products added to the database.');
}

async function startServer() {
  await mongoose.connect(MONGODB_URI);
  await seedProducts();
  configureApp();
  return app.listen(PORT, () => console.log(`LAVEN running at http://localhost:${PORT}`));
}

async function initialize() {
  await mongoose.connect(MONGODB_URI);
  await seedProducts();
  configureApp();
  return app;
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Could not connect to MongoDB:', error.message);
    process.exit(1);
  });
}

module.exports = { app, initialize, startServer };
