const express = require("express");
const cors = require("cors");
const axios = require("axios");
const cheerio = require("cheerio");

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Root route (http://your-domain.vercel.app/api)
app.get("/", (req, res) => {
  res.status(200).json({
    message: "API is working 🚀",
  });
});

// Example route (test endpoint)
app.get("/test", (req, res) => {
  res.json({
    success: true,
    message: "Test route working ✅",
  });
});

// Example scraping route (you can modify this)
app.get("/scrape", async (req, res) => {
  try {
    const url = "https://example.com";

    const response = await axios.get(url);
    const html = response.data;

    const $ = cheerio.load(html);
    const title = $("title").text();

    res.json({
      success: true,
      title: title,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// IMPORTANT: Export for Vercel (NO app.listen)
module.exports = app;