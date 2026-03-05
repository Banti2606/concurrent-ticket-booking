require("dotenv").config();
const express = require("express");
const redisClient = require("./redisClient");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const TOTAL_SEATS = process.env.TOTAL_SEATS || 100;

async function initializeSeats() {
  const seats = await redisClient.get("available_seats");

  if (!seats) {
    await redisClient.set("available_seats", TOTAL_SEATS);
    console.log("Seats initialized:", TOTAL_SEATS);
  }
}

app.get("/", (req, res) => {
  res.send("Concurrent Ticket Booking API Running");
});

app.post("/api/book", async (req, res) => {
  try {

    const lock = await redisClient.set(
      "seat_lock",
      "locked",
      { NX: true, PX: 3000 }
    );

    if (!lock) {
      return res.status(429).json({
        success: false,
        message: "Another booking in progress"
      });
    }

    let seats = await redisClient.get("available_seats");
    seats = parseInt(seats);

    if (seats <= 0) {
      await redisClient.del("seat_lock");

      return res.json({
        success: false,
        message: "No seats available"
      });
    }

    seats--;

    await redisClient.set("available_seats", seats);

    const bookingId = uuidv4();

    await redisClient.del("seat_lock");

    res.json({
      success: true,
      bookingId: bookingId,
      remaining: seats
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.get("/api/seats", async (req, res) => {

  const seats = await redisClient.get("available_seats");

  res.json({
    remaining: seats
  });

});

app.listen(PORT, async () => {
  await initializeSeats();
  console.log(`Booking system running on port ${PORT}`);
});