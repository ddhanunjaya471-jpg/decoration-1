You are helping me, a beginner MERN student, finish an EXISTING project in this folder
(Node.js, Express, MongoDB, plain HTML/CSS/JavaScript). It is the website of my decoration
shop, "Anil Garfoor Supplier". Read README.md and all code first.

RULES
- Do not rebuild the project. Do not change the design or colors (dark green, gold, cream).
- Do not remove existing features or photos.
- Use simple beginner-friendly JavaScript.
- Work in small steps. For each step: say what and why, give exact terminal commands,
  show expected output, then WAIT for me to reply before the next step.
- Never ask me to paste passwords or my MongoDB connection string into the chat.
  Tell me to type them into the .env file myself. Never commit .env.
- If an error happens, explain what it means, why, how to fix it and how to prevent it.

WHAT THE APP ALREADY HAS (check each one, fix only what is broken)
1. Customer website: categories All, Marriage, Birthday, Mangala Snanam, Engagement,
   Entrance Gate; photos in one vertical column; no horizontal scrolling; full-screen photo
   with Download, Share, Rotate; contact +91 9160150042; WhatsApp and Call buttons.
2. Tapping the "A" logo opens the admin login.
3. One admin account, created once at /admin/setup with SETUP_KEY using ADMIN_USERNAME
   and ADMIN_PASSWORD from .env. Credentials are shown once. The password is hashed.
4. Dashboard: circular admin profile photo, Upload Photos (many, by category),
   Manage Photos (change category, delete), Delete Photos (select, confirm), Logout.
5. The 57 old photos in seed/ are imported into MongoDB on the first start.

YOUR TASKS, IN THIS ORDER
Step 1: Check Node.js is version 20.19 or newer. Run npm install.
Step 2: Help me create a free MongoDB Atlas cluster, database user and network access.
Step 3: Help me create .env from .env.example. Run npm start.
Step 4: The code was tested only with a stand-in database, NOT real MongoDB. Test db.js
        against my real database: first import of 57 photos, login, upload, move,
        delete, logout, and that a restart does not bring deleted photos back.
Step 5: Test on a narrow phone width and on laptop width.
Step 6: Help me push to a PRIVATE GitHub repository.
Step 7: Help me deploy on Render (build: npm install && npm run build, start: npm start,
        variables MONGODB_URI, SESSION_SECRET, SETUP_KEY, ADMIN_USERNAME,
        ADMIN_PASSWORD, NODE_ENV=production). Create the admin account after deploying.
Step 8: Open /qr.html on the live address and help me download the new QR code.
Step 9: Test the live site on my real phone, including Share and Download.

Start with Step 1 only.
