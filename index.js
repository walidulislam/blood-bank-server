const express = require("express");
const app = express();
const cors = require("cors");
require("dotenv").config();
const port = process.env.PORT || 3000;
const stripe = require("stripe")(process.env.STRIPE_SECRATE);
const crypto = require("crypto");

const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

app.use(cors());
app.use(express.json());

// Middleware sdk
const verifyFBToken = async (req, res, next) => {
  const token = req.headers.authorization;
  if (!token) {
    return res.status(401).send({ message: "Unauthorized access" });
  }

  try {
    const idToken = token.split(" ")[1];
    const decoded = await admin.auth().verifyIdToken(idToken);
    console.log("decoded info", decoded);
    req.decoded_email = decoded.email;
    next();
  } catch (error) {
    console.error(error);
    res.status(401).send({ message: "Unauthorized access" });
  }
};

const admin = require("firebase-admin");
const decoded = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString(
  "utf8"
);
const serviceAccount = JSON.parse(decoded);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@applicationuser1.8vmcaeg.mongodb.net/?appName=applicationUser1`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    const db = client.db("donation_db");
    const userCollections = db.collection("user");
    const requestsCollections = db.collection("request");
    const fundingCollection = db.collection("funding");
    // await client.connect();

    //Post user info
    app.post("/users", async (req, res) => {
      const userInfo = req.body;
      userInfo.role = "donor";
      userInfo.createdAt = new Date();
      userInfo.status = "active";
      const result = await userCollections.insertOne(userInfo);
      res.send(result);
    });

    //get all users
    app.get("/users", verifyFBToken, async (req, res) => {
      const result = await userCollections.find().toArray();
      res.status(200).send(result);
    });
    // role sent to login page
    app.get("/users/role/:email", async (req, res) => {
      const { email } = req.params;
      const query = { email: email };
      const result = await userCollections.findOne(query);
      res.send(result);
    });

    //user status update
    app.patch("/update/email/status", verifyFBToken, async (req, res) => {
      const { email, status } = req.query;
      const query = { email: email };

      const updateStatus = {
        $set: {
          status: status,
        },
      };
      const result = await userCollections.updateOne(query, updateStatus);
      res.send(result);
    });

    //user role update
    app.patch("/update/email/role", verifyFBToken, async (req, res) => {
      const { email, role } = req.query;
      const query = { email: email };

      const updateRole = {
        $set: {
          role: role,
        },
      };

      const result = await userCollections.updateOne(query, updateRole);
      res.send(result);
    });

    // Request data sent database
    app.post("/requests", verifyFBToken, async (req, res) => {
      const data = req.body;
      const result = await requestsCollections.insertOne(data);
      res.send(result);
    });

    // My request data get
    app.get("/my-request", verifyFBToken, async (req, res) => {
      const email = req.decoded_email;
      const size = Number(req.query.size);
      const page = Number(req.query.page);
      const status = req.query.status;
      const query = {
        requesterEmail: email,
      };
      if (status && status !== "all") {
        query.status = status;
      }
      const result = await requestsCollections
        .find(query)
        .limit(size)
        .skip(size * page)
        .toArray();

      const totalRequest = await requestsCollections.countDocuments(query);
      res.send({ result: result, totalRequest });
    });

    //Get all blood donation requests for Admin & Volunteer
    app.get("/all-requests", verifyFBToken, async (req, res) => {
      const size = Number(req.query.size) || 5;
      const page = Number(req.query.page) || 0;
      const status = req.query.status;

      const query = {};
      if (status && status !== "all") {
        query.status = status;
      }

      const result = await requestsCollections
        .find(query)
        .limit(size)
        .skip(size * page)
        .toArray();

      const totalRequest = await requestsCollections.countDocuments(query);
      res.send({ result: result, totalRequest });
    });

    // Donation Status Update Done/Cancel
    app.patch("/requests/status/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const { status } = req.body;
      const query = { _id: new ObjectId(id) };
      const updateStatus = {
        $set: { status: status },
      };

      const result = await requestsCollections.updateOne(query, updateStatus);
      res.send(result);
    });

    // ১. Delete request
    app.delete("/requests/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await requestsCollections.deleteOne(query);
      res.send(result);
    });

    //Get data for update request
    app.get("/requests/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await requestsCollections.findOne(query);
      res.send(result);
    });

    // Update request
    app.patch("/requests/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const data = req.body;
      const query = { _id: new ObjectId(id) };

      const updateDoc = {
        $set: {
          ...data,
        },
      };

      const result = await requestsCollections.updateOne(query, updateDoc);
      res.send(result);
    });

    //User data get for dashboard profile page
    app.get("/user/:email", verifyFBToken, async (req, res) => {
      const email = req.params.email;
      const result = await userCollections.findOne({ email: email });
      res.send(result);
    });

    // Dashboard profile update
    app.patch("/user/update/:email", verifyFBToken, async (req, res) => {
      const email = req.params.email;
      const updatedData = req.body;
      const query = { email: email };
      const updateDoc = { $set: { ...updatedData } };
      const result = await userCollections.updateOne(query, updateDoc);
      res.send(result);
    });

    //Search donors data
    app.get("/donors", async (req, res) => {
      const { bloodGroup, district, upazila } = req.query;
      const query = {
        blood: bloodGroup,
        district: district,
        upazila: upazila,
      };
      const result = await userCollections.find(query).toArray();
      res.send(result);
    });

    // get pending requests
    app.get("/pending-requests", async (req, res) => {
      const query = { status: "pending" };
      const result = await requestsCollections.find(query).toArray();
      res.send(result);
    });

    // Donation request details
    app.patch(
      "/requests/status-update/:id",
      verifyFBToken,
      async (req, res) => {
        const id = req.params.id;
        const { donorName, donorEmail, status } = req.body;
        const query = { _id: new ObjectId(id) };

        const updateDoc = {
          $set: {
            donorName,
            donorEmail,
            status,
          },
        };

        const result = await requestsCollections.updateOne(query, updateDoc);
        res.send(result);
      }
    );

    // Admin Statistics API
    app.get("/admin-stats", verifyFBToken, async (req, res) => {
      try {
        const totalDonors = await userCollections.countDocuments({
          role: "donor",
        });
        const totalRequests = await requestsCollections.countDocuments();
        const fundingStats = await fundingCollection
          .aggregate([
            { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
          ])
          .toArray();

        const totalFunding =
          fundingStats.length > 0 ? fundingStats[0].totalAmount : 0;

        res.send({
          totalDonors,
          totalRequests,
          totalFunding,
        });
      } catch (error) {
        console.error("Stats fetch error:", error);
        res.status(500).send({ message: "Internal server error" });
      }
    });

    // Payment create
    app.post("/create-payment-checkout", verifyFBToken, async (req, res) => {
      const { donateAmount, donorEmail, donorName } = req.body;
      const amount = Math.round(parseFloat(donateAmount) * 100);

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "usd",
              unit_amount: amount,
              product_data: { name: "Blood Bank Donation" },
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        customer_email: donorEmail,
        success_url: `${process.env.SITE_DOMAIN}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.SITE_DOMAIN}/funding`,
      });
      res.send({ url: session.url });
    });

    // Payment success
    app.post("/funding-success", verifyFBToken, async (req, res) => {
      const { transactionId, userEmail, userName } = req.body;
      const session = await stripe.checkout.sessions.retrieve(transactionId);
      const result = await fundingCollection.insertOne({
        userName,
        userEmail,
        amount: session.amount_total / 100,
        transactionId,
        date: new Date(),
      });
      res.send(result);
    });

    // all payment
    app.get("/all-funding", verifyFBToken, async (req, res) => {
      const result = await fundingCollection
        .find()
        .sort({ date: -1 })
        .toArray();
      res.send(result);
    });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDD!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Hello World! Welcome..");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
