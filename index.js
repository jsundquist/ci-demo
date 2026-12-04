const ms = require("ms");

console.log(`Ten minutes is ${ms("10m")} milliseconds`);
const _ = require("lodash");

console.log(_.template("hello <%= name %>")({ name: "demo" }));
