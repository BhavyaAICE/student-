-- Create the user if it doesn't exist
DO
$do$
BEGIN
   IF NOT EXISTS (
      SELECT FROM pg_catalog.pg_roles
      WHERE  rolname = 'adnaan') THEN

      CREATE ROLE adnaan LOGIN PASSWORD 'AttendSys2024!Secure#';
   ELSE
      ALTER ROLE adnaan WITH PASSWORD 'AttendSys2024!Secure#';
   END IF;
END
$do$;

-- Create the database if it doesn't exist (trick using \gexec)
SELECT 'CREATE DATABASE attendance_db OWNER adnaan'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'attendance_db')\gexec
