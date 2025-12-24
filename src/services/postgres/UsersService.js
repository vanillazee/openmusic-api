const { Pool } = require('pg');
const { nanoid } = require('nanoid');
const bcrypt = require('bcrypt');
const InvariantError = require('../../exceptions/InvariantError');
const NotFoundError = require('../../exceptions/NotFoundError');
const AuthenticationError = require('../../exceptions/AuthenticationError');

class UsersService {
  constructor() {
    this._pool = new Pool();
  }

  async verifyNewUsername(username) {
    const query = { text: 'SELECT username FROM users WHERE username = $1', values: [username] };
    const result = await this._pool.query(query);
    if (result.rows.length) throw new InvariantError('Username sudah digunakan');
  }

  async addUser({ username, password, fullname }) {
    await this.verifyNewUsername(username);

    const id = `user-${nanoid(16)}`;
    const hashed = await bcrypt.hash(password, 10);

    const query = {
      text: 'INSERT INTO users VALUES($1, $2, $3, $4) RETURNING id',
      values: [id, username, hashed, fullname],
    };

    const result = await this._pool.query(query);
    if (!result.rows.length) throw new InvariantError('User gagal ditambahkan');
    return result.rows[0].id;
  }

  async getUserById(id) {
    const query = { text: 'SELECT id, username, fullname FROM users WHERE id = $1', values: [id] };
    const result = await this._pool.query(query);
    if (!result.rows.length) throw new NotFoundError('User tidak ditemukan');
    return result.rows[0];
  }

  async verifyUserCredential(username, password) {
    const query = { text: 'SELECT id, password FROM users WHERE username = $1', values: [username] };
    const result = await this._pool.query(query);

    if (!result.rows.length) throw new AuthenticationError('Kredensial tidak valid');

    const { id, password: hashed } = result.rows[0];
    const match = await bcrypt.compare(password, hashed);
    if (!match) throw new AuthenticationError('Kredensial tidak valid');

    return id;
  }

  async getUsersByUsername(username) {
    const query = {
      text: 'SELECT id, username, fullname FROM users WHERE username ILIKE $1',
      values: [`%${username}%`],
    };
    const result = await this._pool.query(query);
    return result.rows;
  }
}

module.exports = UsersService;