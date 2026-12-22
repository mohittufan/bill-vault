const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema({
  userId: { type: String, required: true, default: 'demo_user_1' },
  title: { type: String, required: true },
  reminderType: {
    type: String,
    enum: [
      'Warranty Expiry',
      'Insurance Renewal',
      'EMI Payment',
      'Electricity Bill',
      'Water / Gas Bill',
      'Subscription Renewal',
      'Vehicle Renewal',
      'Other',
    ],
    default: 'Other',
  },
  dueDate: { type: Date, required: true },
  amount: { type: Number, default: 0 },
  recurring: { type: String, enum: ['None', 'Monthly', 'Yearly'], default: 'None' },
  isCompleted: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('Reminder', reminderSchema);