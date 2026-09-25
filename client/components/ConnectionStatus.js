export default function ConnectionStatus({ 
  status, 
  reconnectAttempt, 
  onReconnect,
  networkQuality,
  stats
}) {
  // Get color based on network quality
  const getNetworkQualityColor = () => {
    switch (networkQuality) {
      case 'poor': return 'bg-red-100 text-red-700';
      case 'moderate': return 'bg-yellow-100 text-yellow-800';
      case 'good': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-md p-2 mb-4">
      <div className="flex items-center space-x-2">
        <span className="text-sm text-indigo-800">
          {status}
          {reconnectAttempt > 0 && ` (Reconnect attempt: ${reconnectAttempt})`}
        </span>
        
        {networkQuality && networkQuality !== 'unknown' && (
          <span className={`text-xs px-2 py-0.5 rounded-full ${getNetworkQualityColor()}`}>
            {networkQuality} connection
          </span>
        )}
        
        {/* Display stats if available */}
        {stats && stats.bitrate > 0 && (
          <span className="text-xs text-gray-600 ml-2">
            ({stats.bitrate} kbps, {stats.roundTripTime}ms)
          </span>
        )}
      </div>
      
      <button 
        onClick={onReconnect}
        className="bg-indigo-600 text-white text-xs px-2 py-1 rounded hover:bg-indigo-700"
      >
        Reconnect
      </button>
    </div>
  );
}
