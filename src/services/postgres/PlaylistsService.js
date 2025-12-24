const { Pool } = require('pg');
const { nanoid } = require('nanoid');
const InvariantError = require('../../exceptions/InvariantError');
const NotFoundError = require('../../exceptions/NotFoundError');
const AuthorizationError = require('../../exceptions/AuthorizationError');

class PlaylistsService {
  constructor(collaborationsService, activitiesService) {
    this._pool = new Pool();
    this._collaborationsService = collaborationsService;
    this._activitiesService = activitiesService;
  }

  async addPlaylist({ name, owner }) {
    const id = `playlist-${nanoid(16)}`;
    const query = {
      text: 'INSERT INTO playlists VALUES($1, $2, $3) RETURNING id',
      values: [id, name, owner],
    };
    const result = await this._pool.query(query);
    if (!result.rows.length) throw new InvariantError('Playlist gagal ditambahkan');
    return result.rows[0].id;
  }

  async getPlaylists(userId) {
    const query = {
      text: `
        SELECT p.id, p.name, u.username
        FROM playlists p
        JOIN users u ON u.id = p.owner
        LEFT JOIN collaborations c ON c.playlist_id = p.id
        WHERE p.owner = $1 OR c.user_id = $1
        GROUP BY p.id, u.username
        ORDER BY p.name ASC`,
      values: [userId],
    };
    const result = await this._pool.query(query);
    return result.rows;
  }

  async deletePlaylistById(playlistId) {
    const query = { text: 'DELETE FROM playlists WHERE id = $1 RETURNING id', values: [playlistId] };
    const result = await this._pool.query(query);
    if (!result.rows.length) throw new NotFoundError('Playlist tidak ditemukan');
  }

  async verifyPlaylistOwner(playlistId, userId) {
    const query = { text: 'SELECT owner FROM playlists WHERE id = $1', values: [playlistId] };
    const result = await this._pool.query(query);
    if (!result.rows.length) throw new NotFoundError('Playlist tidak ditemukan');
    if (result.rows[0].owner !== userId) throw new AuthorizationError('Anda tidak berhak mengakses resource ini');
  }

  async verifyPlaylistAccess(playlistId, userId) {
    try {
      await this.verifyPlaylistOwner(playlistId, userId);
    } catch (error) {
      if (error instanceof NotFoundError) throw error;
      if (!this._collaborationsService) throw error;

      try {
        await this._collaborationsService.verifyCollaborator(playlistId, userId);
      } catch {
        throw error;
      }
    }
  }

  async verifySongExists(songId) {
    const query = { text: 'SELECT id FROM songs WHERE id = $1', values: [songId] };
    const result = await this._pool.query(query);
    if (!result.rows.length) throw new NotFoundError('Lagu tidak ditemukan');
  }

  async addSongToPlaylist({ playlistId, songId, userId }) {
    await this.verifySongExists(songId);

    const id = `playlistSong-${nanoid(16)}`;
    const query = {
      text: 'INSERT INTO playlist_songs VALUES($1, $2, $3) RETURNING id',
      values: [id, playlistId, songId],
    };
    const result = await this._pool.query(query);
    if (!result.rows.length) throw new InvariantError('Lagu gagal ditambahkan ke playlist');

    if (this._activitiesService) {
      await this._activitiesService.addActivity({ playlistId, songId, userId, action: 'add' });
    }
  }

  async deleteSongFromPlaylist({ playlistId, songId, userId }) {
    const query = {
      text: 'DELETE FROM playlist_songs WHERE playlist_id = $1 AND song_id = $2 RETURNING id',
      values: [playlistId, songId],
    };
    const result = await this._pool.query(query);
    if (!result.rows.length) throw new InvariantError('Lagu gagal dihapus dari playlist');

    if (this._activitiesService) {
      await this._activitiesService.addActivity({ playlistId, songId, userId, action: 'delete' });
    }
  }

  async getPlaylistSongs(playlistId) {
    const playlistQuery = {
      text: `
        SELECT p.id, p.name, u.username
        FROM playlists p
        JOIN users u ON u.id = p.owner
        WHERE p.id = $1`,
      values: [playlistId],
    };
    const playlistResult = await this._pool.query(playlistQuery);
    if (!playlistResult.rows.length) throw new NotFoundError('Playlist tidak ditemukan');

    const songsQuery = {
      text: `
        SELECT s.id, s.title, s.performer
        FROM playlist_songs ps
        JOIN songs s ON s.id = ps.song_id
        WHERE ps.playlist_id = $1
        ORDER BY s.title ASC`,
      values: [playlistId],
    };
    const songsResult = await this._pool.query(songsQuery);

    return {
      ...playlistResult.rows[0],
      songs: songsResult.rows,
    };
  }
}

module.exports = PlaylistsService;