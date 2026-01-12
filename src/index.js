const app = require('./app');
const port = process.env.PORT || 5001;
const routes = require('./routes');
console.log("src index");

app.use('/', routes);

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});