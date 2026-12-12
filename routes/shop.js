const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const featured = await Product.find({ isActive: true, featured: true }).sort({ createdAt: -1 }).limit(4);
    res.render('shop/index', { pageTitle: 'Luxury Soap & Gifts', featured });
  } catch (err) { next(err); }
});

router.get('/checkout', async (req, res, next) => {
  try {
    const cart = req.session.cart || [];
    const ids = cart.map(i => i.productId);
    const products = await Product.find({ _id: { $in: ids }, isActive: true });
    const items = cart.map(item => {
      const product = products.find(p => p._id.toString() === item.productId);
      if (!product) return null;
      const quantity = Math.min(item.quantity, product.stock);
      return { product, quantity, lineTotal: product.price * quantity };
    }).filter(Boolean);
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    res.render('checkout/index', { pageTitle: 'Checkout', items, subtotal });
  } catch (err) { next(err); }
});

router.get('/shop', async (req, res, next) => {
  try {
    const filter = { isActive: true };
    if (req.query.category) filter.category = req.query.category;
    if (req.query.q) filter.title = { $regex: req.query.q, $options: 'i' };
    const products = await Product.find(filter).sort({ featured: -1, createdAt: -1 });
    const categories = await Product.distinct('category', { isActive: true });
    res.render('products/list', { pageTitle: 'Shop Collection', products, categories, search: req.query.q || '', selectedCategory: req.query.category || '' });
  } catch (err) { next(err); }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, isActive: true });
    if (!product) return res.status(404).render('404', { pageTitle: 'Product not found' });
    const related = await Product.find({ isActive: true, category: product.category, _id: { $ne: product._id } }).limit(3);
    res.render('products/detail', { pageTitle: product.title, product, related });
  } catch (err) { next(err); }
});

router.get('/orders/track', (req, res) => res.render('orders/track', { pageTitle: 'Track your order', order: null, searched: false }));
router.post('/orders/track', async (req, res, next) => {
  try {
    const orderNumber = String(req.body.orderNumber || '').trim();
    const phone = String(req.body.phone || '').trim();
    const order = await Order.findOne({ orderNumber, 'customer.phone': phone });
    res.render('orders/track', { pageTitle: 'Track your order', order, searched: true });
  } catch (err) { next(err); }
});

module.exports = router;
