const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const morgan = require('morgan');
const routes = require('./routes');

const app = express();

// Session configuration
app.use(session({
  secret: process.env.JWT_SECRET || "babykrish",
  resave: false,
  saveUninitialized : false,
  cookie: {
    httpOnly: true,
    maxAge: 8 * 3600000, // 8 hours
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "None" : "Lax"
  }
}));



// Middleware
app.use(cors({ 
  origin: ["http://localhost:5173","http://172.31.96.1:5173", "https://pbcmswpf-5173.inc1.devtunnels.ms","https://bvjt89hr-5173.inc1.devtunnels.ms"],
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(cookieParser());
app.use(morgan('dev'));
app.use(express.urlencoded({ extended: true }));
// Routes
app.use('/', routes);
app.use("/uploads", express.static("uploads"));
// Error handling
app.use((err, req, res, next) => {  
  console.error(err.stack);
  res.status(500).json({ success: false, message: "Something went wrong!" });
});

module.exports = app;