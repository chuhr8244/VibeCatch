const https = require('https');
const pool = require('../db');
const { addHistoryEntry, getHistoryEntries } = require('../serverData');

const WEATHER_OPTIONS = ['맑음', '흐림', '눈', '비', '더움', '쌀쌀', '추움'];
const MOOD_OPTIONS = ['상쾌', '보통', '기쁨', '우울', '슬픔', '화남'];
const GENRE_OPTIONS = ['Pop', 'Rock', 'Hip-Hop', 'Ballad', 'Jazz', 'Classic', 'Rhythm and Blues & Soul', 'Electronic Dance Music'];

const FALLBACK_VIDEOS = [
  { videoId: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', channelTitle: 'Rick Astley' },
  { videoId: '9bZkp7q19f0', title: 'Gangnam Style', channelTitle: 'officialpsy' },
  { videoId: 'YQHsXMglC9A', title: 'Uptown Funk', channelTitle: 'Mark Ronson' },
];

const recommendVideos = async (req, res, next) => {
  try {
    const { weather = '맑음', mood = '상쾌', genre = 'Pop' } = req.body;

    if (!WEATHER_OPTIONS.includes(weather) || !MOOD_OPTIONS.includes(mood) || !GENRE_OPTIONS.includes(genre)) {
      return res.status(400).json({ error: '날씨, 기분, 장르 값이 올바르지 않습니다.' });
    }

    const query = `${genre} ${weather} ${mood} 노래`;
    const apiKey = process.env.YOUTUBE_API_KEY || process.env.youtube_api_key;

    let videos = [];
    let apiMessage = '추천 실패';

    if (apiKey) {
      try {
        const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=3&q=${encodeURIComponent(query)}&key=${apiKey}`;
        const youtubeResponse = await fetchYouTube(apiUrl);
        if (youtubeResponse.items && youtubeResponse.items.length > 0) {
          videos = youtubeResponse.items.map((item) => ({
            videoId: item.id.videoId,
            title: item.snippet.title,
            channelTitle: item.snippet.channelTitle,
            hitCount: 0,
          }));
          apiMessage = 'YouTube Data API 요청 성공';
        }
      } catch (err) {
        apiMessage = `YouTube API 오류: ${err.message}`;
      }
    } else {
      apiMessage = 'YouTube API 키가 없어 기본 추천으로 대체되었습니다.';
    }

    if (videos.length === 0) {
      videos = FALLBACK_VIDEOS.map((video) => ({ ...video, hitCount: 0 }));
    }

    const message = `${weather} / ${mood} / ${genre} 조합에 맞는 추천 음악을 준비했습니다.`;
    return res.json({ message, apiMessage, videos });
  } catch (err) {
    next(err);
  }
};

const addToHistory = async (req, res, next) => {
  try {
    const { videoId, title, channelTitle } = req.body;
    const userContext = req.user || null;

    if (!videoId || !title) {
      return res.status(400).json({ error: 'videoId와 제목이 필요합니다.' });
    }

    const entry = addHistoryEntry({ userContext, videoId, title, channelTitle });
    res.status(201).json({ message: '재생 기록이 저장되었습니다.', item: entry });
  } catch (err) {
    next(err);
  }
};

const getHistory = async (req, res, next) => {
  try {
    const { sortBy = 'latest', query = '' } = req.query;
    const userContext = req.user || null;
    const history = getHistoryEntries(userContext, { sortBy, query });
    res.json({ history });
  } catch (err) {
    next(err);
  }
};

const incrementHit = async (req, res, next) => {
  try {
    const { videoId } = req.params;
    const userContext = req.user || null;
    const history = getHistoryEntries(userContext, { sortBy: 'latest', query: '' });
    const target = history.find((item) => item.videoId === videoId);

    if (!target) {
      return res.status(404).json({ error: '해당 기록을 찾을 수 없습니다.' });
    }

    target.hitCount += 1;
    res.json({ message: '히트수가 증가했습니다.', hitCount: target.hitCount });
  } catch (err) {
    next(err);
  }
};

function fetchYouTube(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (resp) => {
      let data = '';
      resp.on('data', (chunk) => data += chunk);
      resp.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            reject(new Error(parsed.error.message || 'YouTube API 오류'));
            return;
          }
          resolve(parsed);
        } catch (err) {
          reject(err);
        }
      });
    }).on('error', reject);
  });
}

module.exports = {
  recommendVideos,
  addToHistory,
  getHistory,
  incrementHit,
};
