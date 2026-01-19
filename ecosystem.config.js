module.exports = {
  apps : [
      {
        name: "apipuloadnew",
        script: "./index.js",
        instances: 2,
        exec_mode: "cluster",
        watch: true,
        increment_var : 'PORT',
        env: {
            "PORT": 8011,
            "NODE_ENV": "production"
        }
      }
  ]
}