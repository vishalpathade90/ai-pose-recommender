// MediaPipe Pose Detection — integrates with app's existing camera stream
(function(){
  window.mediaPipePose = null;
  window.lastPoseResults = null;

  function waitForMediaPipe() {
    if (typeof Pose === 'undefined') {
      console.warn('Waiting for MediaPipe Pose...');
      setTimeout(waitForMediaPipe, 300);
      return;
    }

    try {
      window.mediaPipePose = new Pose({
        locateFile: (file) => 'https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5/' + file
      });
      
      window.mediaPipePose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.5
      });

      window.mediaPipePose.onResults(onPoseResults);
      console.log('✅ MediaPipe Pose initialized successfully');
    } catch(e) {
      console.error('Failed to initialize MediaPipe Pose:', e);
    }
  }

  function onPoseResults(results) {
    if (!results || !results.poseLandmarks) return;
    
    window.lastPoseResults = results;
    
    // Store landmarks for server analysis
    if (window.G) {
      window.G.latestPose = results.poseLandmarks.map(function(l){
        return { x: l.x, y: l.y, z: l.z, visibility: l.visibility };
      });
    }

    // Draw landmarks on canvas if video is playing
    var video = document.getElementById('video');
    var canvas = document.getElementById('canvas');
    if (video && video.style.display !== 'none' && canvas && video.videoWidth > 0) {
      drawPoseOnCanvas(canvas, results);
    }
  }

  function drawPoseOnCanvas(canvas, results) {
    if (!results.poseLandmarks || !canvas) return;
    
    var ctx = canvas.getContext('2d');
    var video = document.getElementById('video');
    
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    try {
      // Draw connections
      if (typeof drawConnectors !== 'undefined' && typeof POSE_CONNECTIONS !== 'undefined') {
        drawConnectors(ctx, results.poseLandmarks, POSE_CONNECTIONS, {
          color: '#00FFB9',
          lineWidth: 2
        });
      }
      
      // Draw landmarks
      if (typeof drawLandmarks !== 'undefined') {
        drawLandmarks(ctx, results.poseLandmarks, {
          color: '#FF0066',
          lineWidth: 1,
          radius: 2
        });
      }
    } catch(e) {
      // Drawing utilities optional
    }

    ctx.restore();
  }

  // Hook into the app's capture function to send frame to MediaPipe
  window.runPoseDetectionOnFrame = function(imageElement) {
    if (!window.mediaPipePose || !imageElement) return;
    try {
      window.mediaPipePose.send({ image: imageElement });
    } catch(e) {
      console.warn('Pose detection failed:', e.message);
    }
  };

  // Start MediaPipe when page loads
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForMediaPipe);
  } else {
    waitForMediaPipe();
  }
})();
