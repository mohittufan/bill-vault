const mongoose = require('mongoose');

const billSchema = new mongoose.Schema({
  userId: { type: String, required: true, default: 'demo_user_1' },
  productName: { type: String, required: true },
  folder: {
    type: String,
    enum: [
      'Shopping Bills',
      'Personal Documents',
      'Business Documents',
      'Medical Bills',
      'Vehicle Documents',
      'Home & Property',
      'Education Documents',
    ],
    default: 'Shopping Bills',
  },
  category: { type: String, default: 'Other' },
  brand: { type: String, default: '' },
  modelNumber: { type: String, default: '' },
  storeName: { type: String, default: '' },
  invoiceNumber: { type: String, default: '' },
  amount: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  paymentMethod: { type: String, default: '' },
  purchaseDate: { type: Date, default: Date.now },
  warrantyMonths: { type: Number, default: 12 },
  warrantyExpiryDate: { type: Date },
  guaranteeMonths: { type: Number, default: 0 },
  billImageUrl: { type: String, default: '' },
  fileType: { type: String, default: 'image' }, // 'image' or 'pdf'
  notes: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Bill', billSchema);