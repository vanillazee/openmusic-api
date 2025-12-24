const autoBind = require('auto-bind').default;

class PlaylistActivitiesHandler {
  constructor(playlistsService, playlistActivitiesService) {
    this._playlistsService = playlistsService;
    this._playlistActivitiesService = playlistActivitiesService;

    autoBind(this);
  }

  async getPlaylistActivitiesHandler(request) {
    const { id: playlistId } = request.params;
    const { id: userId } = request.auth.credentials;

    await this._playlistsService.verifyPlaylistAccess(playlistId, userId);
    const activities = await this._playlistActivitiesService.getActivities(playlistId);

    return {
      status: 'success',
      data: {
        playlistId,
        activities,
      },
    };
  }
}

module.exports = PlaylistActivitiesHandler;