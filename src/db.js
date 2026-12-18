'use strict';

const fs = require('fs');
const net = require('net');
const path = require('path');
const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const config = require('./config');

let memoryServer = null;
let bucket = null;

// Quick TCP probe used to detect a mongod left running by a previous process.
function portOpen(port, host = '127.0.0.1', timeoutMs = 600) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const finish = (open) => { socket.destroy(); resolve(open); };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.once('timeout', () => finish(false));
    socket.connect(port, host);
  });
}

async function connect() {
  let uri = config.mongoUri;

  if (!uri) {
    if (config.useMemoryDb || !config.isProd) {
      // Development convenience: run a local mongod with a persistent data directory.
      // Unlike a purely in-memory instance, classes/grades/files survive server restarts.
      // eslint-disable-next-line no-console
      console.warn(`[db] No MONGODB_URI set; using persistent local MongoDB at ${config.memoryDbPath}.`);
      fs.mkdirSync(config.memoryDbPath, { recursive: true });

      // If a previous node process was force-killed, its mongod may briefly
      // outlive it. Reuse that server instead of starting a second one on the
      // same data directory (which would fail to acquire the WiredTiger lock).
      const uriFile = path.join(config.memoryDbPath, 'memory-server.uri');
      let savedUri = '';
      try { savedUri = fs.readFileSync(uriFile, 'utf8').trim(); } catch { /* first run */ }
      const portMatch = savedUri.match(/:(\d+)\//);
      if (portMatch && await portOpen(Number(portMatch[1]))) {
        uri = savedUri;
        // eslint-disable-next-line no-console
        console.warn('[db] Reusing local MongoDB already running at ' + uri);
      }

      if (!uri) {
        // No live mongod: stale lock files from an unclean shutdown are safe to clear.
        for (const name of ['mongod.lock', 'WiredTiger.lock']) {
          try { fs.unlinkSync(path.join(config.memoryDbPath, name)); } catch { /* absent */ }
        }
        // eslint-disable-next-line global-require
        const { MongoMemoryServer } = require('mongodb-memory-server');
        memoryServer = await MongoMemoryServer.create({
          instance: { dbPath: config.memoryDbPath, launchTimeout: 90000 },
        });
        uri = memoryServer.getUri(config.mongoDbName);
        try { fs.writeFileSync(uriFile, uri); } catch { /* non-fatal */ }
      }
    } else {
      throw new Error('MONGODB_URI is required in production. Set it to your MongoDB Atlas connection string.');
    }
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { dbName: config.mongoDbName, serverSelectionTimeoutMS: 15000 });

  // GridFS bucket for file binaries (MongoDB Atlas stores original file bytes).
  bucket = new GridFSBucket(mongoose.connection.db, { bucketName: config.gridFsBucket });

  // eslint-disable-next-line no-console
  console.log(`[db] connected to MongoDB (db="${config.mongoDbName}")`);
  return mongoose;
}

function getBucket() {
  if (!bucket) throw new Error('GridFS bucket not initialized; database not connected.');
  return bucket;
}

async function disconnect() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
  memoryServer = null;
  bucket = null;
}

module.exports = { connect, disconnect, getBucket, mongoose };
