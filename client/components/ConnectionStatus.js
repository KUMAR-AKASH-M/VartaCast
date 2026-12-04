export default function ConnectionStatus({
  status,
  hasJoinedRoom = false,
  joinTimedOut = false,
  joinError = null,
  mediaWarning = null,
  reconnectAttempt,
  onReconnect,
  networkQuality,
  stats
}) {
  const getNetworkQualityColor = () => {
    switch (networkQuality) {
      case 'poor': return 'bg-red-500/20 text-red-200 border border-red-500/30';
      case 'moderate': return 'bg-amber-500/20 text-amber-200 border border-amber-500/30';
      case 'good': return 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30';
      default: return 'bg-gray-800 text-gray-300 border border-white/10';
    }
  };

  const isHealthy = hasJoinedRoom && !joinError && !joinTimedOut;
  const dotClass = joinError
    ? 'bg-red-500'
    : joinTimedOut
      ? 'bg-amber-400 animate-pulse'
      : isHealthy
        ? 'bg-emerald-400'
        : 'bg-orange-400 animate-pulse';

  return (
    <div className="mb-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-900/80 backdrop-blur-md border border-white/15 rounded-xl px-4 py-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`inline-block w-2.5 h-2.5 rounded-full ${dotClass}`} />
          <span className="text-sm font-medium text-gray-100">
            {status}
            {reconnectAttempt > 0 && ` (Attempt ${reconnectAttempt})`}
          </span>

          {networkQuality && networkQuality !== 'unknown' && (
            <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${getNetworkQualityColor()}`}>
              {networkQuality} connection
            </span>
          )}

          {stats && stats.bitrate > 0 && (
            <span className="text-xs text-gray-400">
              ({stats.bitrate} kbps, {stats.roundTripTime}ms)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onReconnect}
          className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium px-3 py-1.5 rounded-lg border border-indigo-400/30 transition-colors"
        >
          Reconnect
        </button>
      </div>

      {joinTimedOut && !hasJoinedRoom && (
        <div className="bg-amber-500/15 border border-amber-500/30 text-amber-100 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Connection is taking longer than expected. Make sure the studio server is running and your sign-in session is active, then click Reconnect.
          </span>
        </div>
      )}

      {mediaWarning && (
        <div className="bg-gray-800/80 border border-white/15 text-gray-200 rounded-xl px-4 py-2 text-xs">
          {mediaWarning}
        </div>
      )}
    </div>
  );
}
