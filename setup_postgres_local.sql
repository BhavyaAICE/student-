-- PostgreSQL Database Setup Script for Student Attendance System
-- This script creates the database for local development
-- Run this as the postgres superuser

-- Create the database if it doesn't exist
SELECT 'CREATE DATABASE attendance_db'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'attendance_db')\gexec

-- Grant all privileges on the database to postgres user
GRANT ALL PRIVILEGES ON DATABASE attendance_db TO postgres;

-- Connect to the newly created database
\c attendance_db

-- Grant schema permissions
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;
