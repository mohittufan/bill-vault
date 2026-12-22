const express = require('express');
const router = express.Router();
const Bill = require('../models/Bill');
const Reminder = require('../models/Reminder');
const { cloudinary, upload } = require('../config/cloudinary');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// 1. AI Bill & Document Scanner (Supports Images & PDFs)
router.post('/scan', upload.single('billImage'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded.' });
    }

    const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

    const prompt = `
      Analyze this bill, receipt, invoice, or document carefully and return ONLY a valid JSON object (no markdown, no backticks).
      Extract these exact fields:
      {
        "productName": "Main item/service or document title",
        "folder": "Must be one of: Shopping Bills, Personal Documents, Business Documents, Medical Bills, Vehicle Documents, Home & Property, Education Documents",
        "category": "Mobile, Laptop, TV, Appliances, Medical, Grocery, Fuel, Utility, or Other",
        "brand": "Brand or company name if visible, else empty string",
        "modelNumber": "Model/serial number if visible, else empty string",
        "storeName": "Merchant, hospital, school, or store name",
        "invoiceNumber": "Invoice, bill, or receipt number if visible, else empty string",
        "amount": "Final total amount as a plain number (e.g., 24999), else 0",
        "taxAmount": "Total GST/Tax amount as a plain number, else 0",
        "paymentMethod": "UPI, Card, Cash, NetBanking, or empty string",
        "purchaseDate": "YYYY-MM-DD format (if missing, use today's date)",
        "warrantyMonths": "Warranty duration in months as number (default 12 for electronics, 0 for non-warranty items like medical/groceries)"
      }
    `;

    const filePart = {
      inlineData: {
        data: req.file.buffer.toString('base64'),
        mimeType: req.file.mimetype,
      },
    };

    const result = await model.generateContent([prompt, filePart]);
    let text = result.response.text().trim().replace(/```json|```/g, '').trim();
    const extractedData = JSON.parse(text);

    res.json({ success: true, data: extractedData });
  } catch (error) {
    console.error('AI Scan Error:', error);
    res.status(500).json({ success: false, message: 'Could not extract data automatically.' });
  }
});

// 2. Add Bill with Duplicate Detection & Auto-Reminder Creation
router.post('/add', upload.single('billImage'), async (req, res) => {
  try {
    const {
      userId, productName, folder, category, brand, modelNumber,
      storeName, invoiceNumber, amount, taxAmount, paymentMethod,
      purchaseDate, warrantyMonths, guaranteeMonths, notes, forceSave,
    } = req.body;

    const uid = userId || 'demo_user_1';
    const pDate = new Date(purchaseDate || Date.now());
    const numericAmount = Number(amount) || 0;

    // Duplicate Detection Check (unless user clicked "Save Anyway")
    if (forceSave !== 'true') {
      const startOfDay = new Date(pDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(pDate);
      endOfDay.setHours(23, 59, 59, 999);

      const duplicateQuery = { userId: uid };
      if (invoiceNumber && invoiceNumber.trim() !== '') {
        duplicateQuery.invoiceNumber = invoiceNumber.trim();
      } else {
        duplicateQuery.storeName = storeName || '';
        duplicateQuery.amount = numericAmount;
        duplicateQuery.purchaseDate = { $gte: startOfDay, $lte: endOfDay };
      }

      const existing = await Bill.findOne(duplicateQuery);
      if (existing) {
        return res.status(409).json({
          success: false,
          isDuplicate: true,
          message: `Similar bill found: "${existing.productName}" (₹${existing.amount}) from ${existing.storeName || 'same merchant'}.`,
          existingBill: existing,
        });
      }
    }

    // Upload Image or PDF to Cloudinary
    let billImageUrl = '';
    let fileType = 'image';
    if (req.file) {
      const isPdf = req.file.mimetype === 'application/pdf';
      fileType = isPdf ? 'pdf' : 'image';
      const b64 = Buffer.from(req.file.buffer).toString('base64');
      const dataURI = `data:${req.file.mimetype};base64,${b64}`;

      const uploadResult = await cloudinary.uploader.upload(dataURI, {
        folder: 'virtual_billvalet',
        resource_type: 'auto',
      });
      billImageUrl = uploadResult.secure_url;
    }

    const wMonths = Number(warrantyMonths) || 0;
    const expiryDate = new Date(pDate);
    expiryDate.setMonth(expiryDate.getMonth() + wMonths);

    const newBill = new Bill({
      userId: uid,
      productName,
      folder: folder || 'Shopping Bills',
      category: category || 'Other',
      brand,
      modelNumber,
      storeName,
      invoiceNumber,
      amount: numericAmount,
      taxAmount: Number(taxAmount) || 0,
      paymentMethod,
      purchaseDate: pDate,
      warrantyMonths: wMonths,
      warrantyExpiryDate: wMonths > 0 ? expiryDate : null,
      guaranteeMonths: Number(guaranteeMonths) || 0,
      billImageUrl,
      fileType,
      notes,
    });

    await newBill.save();

    // Auto-create a Warranty Expiry Reminder if warranty > 0 months
    if (wMonths > 0) {
      const reminderDate = new Date(expiryDate);
      reminderDate.setDate(reminderDate.getDate() - 7); // 7 days before expiry
      await Reminder.create({
        userId: uid,
        title: `${productName} Warranty Expiring`,
        reminderType: 'Warranty Expiry',
        dueDate: reminderDate > new Date() ? reminderDate : expiryDate,
        amount: 0,
      });
    }

    res.status(201).json({ success: true, bill: newBill });
  } catch (error) {
    console.error('Error adding bill:', error);
    res.status(500).json({ success: false, message: 'Failed to save bill.' });
  }
});

// 3. Get Bills + Expense Analytics Summary
router.get('/:userId', async (req, res) => {
  try {
    const bills = await Bill.find({ userId: req.params.userId }).sort({ createdAt: -1 });

    const now = new Date();
    let monthlyTotal = 0;
    let yearlyTotal = 0;
    const folderBreakdown = {};

    bills.forEach((b) => {
      const d = new Date(b.purchaseDate);
      if (d.getFullYear() === now.getFullYear()) {
        yearlyTotal += b.amount;
        if (d.getMonth() === now.getMonth()) {
          monthlyTotal += b.amount;
        }
      }
      folderBreakdown[b.folder] = (folderBreakdown[b.folder] || 0) + b.amount;
    });

    res.json({
      success: true,
      bills,
      analytics: { monthlyTotal, yearlyTotal, folderBreakdown },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load bills.' });
  }
});

// 4. Delete a Bill
router.delete('/:id', async (req, res) => {
  try {
    await Bill.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

// 5. Reminders Endpoints
router.get('/reminders/:userId', async (req, res) => {
  try {
    const reminders = await Reminder.find({ userId: req.params.userId }).sort({ dueDate: 1 });
    res.json({ success: true, reminders });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

router.post('/reminders/add', async (req, res) => {
  try {
    const reminder = await Reminder.create(req.body);
    res.status(201).json({ success: true, reminder });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

router.delete('/reminders/:id', async (req, res) => {
  try {
    await Reminder.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

// ==========================================
// ADMIN PANEL ROUTES (ALL USERS DATA)
// ==========================================

// 1. Get All Bills, All Reminders & Global Stats
router.get('/admin/all', async (req, res) => {
  try {
    const bills = await Bill.find({}).sort({ createdAt: -1 });
    const reminders = await Reminder.find({}).sort({ dueDate: 1 });

    const totalRevenueTracked = bills.reduce((sum, b) => sum + (b.amount || 0), 0);
    const totalTaxTracked = bills.reduce((sum, b) => sum + (b.taxAmount || 0), 0);
    const activeWarranties = bills.filter(
      (b) => b.warrantyExpiryDate && new Date(b.warrantyExpiryDate) > new Date()
    ).length;
    const uniqueUsers = [...new Set(bills.map((b) => b.userId))].length;

    res.json({
      success: true,
      stats: {
        totalBills: bills.length,
        totalRevenueTracked,
        totalTaxTracked,
        activeWarranties,
        uniqueUsers,
        totalReminders: reminders.length,
      },
      bills,
      reminders,
    });
  } catch (error) {
    console.error('Admin Fetch Error:', error);
    res.status(500).json({ success: false, message: 'Failed to load admin data.' });
  }
});

// 2. Admin Delete Any Bill
router.delete('/admin/bill/:id', async (req, res) => {
  try {
    await Bill.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

// 3. Admin Delete Any Reminder
router.delete('/admin/reminder/:id', async (req, res) => {
  try {
    await Reminder.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

module.exports = router;