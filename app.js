const express = require('express');
const cors = require('cors')
const app = express();
// Import your router
const reqlineRouter = require('./routes/reqline.Routes');
app.use(express.json());
app.use(cors())

app.use('/', reqlineRouter);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));