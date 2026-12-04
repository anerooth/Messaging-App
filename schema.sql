-- Users Table
CREATE TABLE users(
id SERIAL PRIMARY KEY,
name TEXT UNIQUE NOT NULL,
password TEXT NOT NULL
);


-- Public Feed Table
CREATE TABLE public_posts(
id SERIAL PRIMARY KEY,
title TEXT NOT NULL,
content TEXT NOT NULL,
user_name TEXT NOT NULL,
time TIMESTAMP,
FOREIGN KEY(user_name) REFERENCES users(name)
);

ALTER TABLE public_posts ALTER COLUMN time SET DEFAULT CURRENT_TIMESTAMP;

-- Private Messages Table
CREATE TABLE private_messages(
id SERIAL PRIMARY KEY,
senders_name TEXT NOT NULL,
receivers_name TEXT NOT NULL,
message TEXT NOT NULL,
time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
FOREIGN KEY(senders_name) REFERENCES users(name),
FOREIGN KEY(receivers_name) REFERENCES users(name)
)

