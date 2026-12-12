const express = require('express');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Order = require('../models/Order');
const router = express.Router();

router.get('/checkout', (req, res) => res.redirect('/checkout'));

router.get('/', (req, res) => {
  if (!req.session.user) return res.redirect('/auth/login');
  Order.find({ 'customer.userId': req.session.user.id }).sort({ createdAt: -1 })
    .then(orders => res.render('account/orders', { pageTitle: 'My Orders', orders }))
    .catch(() => res.status(500).render('500', { pageTitle: 'Error' }));
});

router.post('/', async (req, res, next) => {
  try {
    const cart = req.session.cart || [];
    if (!cart.length) {
      req.session.flash = { type: 'error', message: 'Your bag is empty.' };
      return res.redirect('/cart');
    }

    const ids = cart.filter(i => mongoose.isValidObjectId(i.productId)).map(i => i.productId);
    const products = await Product.find({ _id: { $in: ids }, isActive: true });
    const items = [];
    for (const item of cart) {
      const product = products.find(p => p._id.toString() === item.productId);
      if (!product || item.quantity < 1 || item.quantity > product.stock) {
        req.session.flash = { type: 'error', message: 'A product is unavailable or its stock changed. Please review your bag.' };
        return res.redirect('/cart');
      }
      items.push({ productId: product._id, title: product.title, price: product.price, quantity: item.quantity, image: product.image });
    }

    const name = String(req.body.name || '').trim();
    const phone = String(req.body.phone || '').trim();
    const address = String(req.body.address || '').trim();
    const city = String(req.body.city || '').trim();
    const email = String(req.body.email || '').trim();
    if (!name || !phone || !address || !city) {
      req.session.flash = { type: 'error', message: 'Please complete all required delivery fields.' };
      return res.redirect('/checkout');
    }

    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const shippingFee = subtotal >= 1500 ? 0 : 50;
    const orderNumber = `LV-${Date.now().toString().slice(-8)}`;

    // Decrease stock atomically for each item; restore prior decrements if any item fails.
    const decremented = [];
    for (const item of items) {
      const updated = await Product.findOneAndUpdate(
        { _id: item.productId, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { new: true }
      );
      if (!updated) {
        for (const prev of decremented) await Product.updateOne({ _id: prev.productId }, { $inc: { stock: prev.quantity } });
        req.session.flash = { type: 'error', message: 'Stock changed while checking out. Please review your bag.' };
        return res.redirect('/cart');
      }
      decremented.push(item);
    }

    let order;
    try {
      order = await Order.create({
        orderNumber,
        customer: {
          userId: req.session.user?.id || null,
          name, phone, address, city,
          email: email || req.session.user?.email || ''
        },
        items, subtotal, shippingFee, total: subtotal + shippingFee,
        paymentMethod: 'cod',
        giftMessage: String(req.body.giftMessage || '').trim().slice(0, 500)
      });
    } catch (err) {
      for (const prev of decremented) await Product.updateOne({ _id: prev.productId }, { $inc: { stock: prev.quantity } });
      throw err;
    }

    req.session.cart = [];
    res.render('orders/success', { pageTitle: 'Order received', order });
  } catch (err) { next(err); }
});

module.exports = router;
