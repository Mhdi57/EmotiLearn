import React from 'react';
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react';
import App from './App';
import ActivityScreen from './ActivityScreen';
import CameraView from './components/CameraView';
import ParentPinModal from './components/ParentPinModal';
import ParentDashboard from './components/ParentDashboard';
import {
  CHARACTER_STORAGE_KEY,
  DEFAULT_CHARACTER_ID,
  PIKO_CHARACTERS,
} from './components/CharacterSelectScreen';
import {
  HISTORY_STORAGE_KEY,
  LEVEL_PROGRESS_STORAGE_KEY,
  getCompletedLevels,
  getHouseStatus,
  markLevelCompleted,
  normalizeHistoryRecord,
  saveProgress,
} from './utils/api';

describe('PIKO Full Application Suite (Phases 1a, 1b, 2, 3, 4 & 5)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.localStorage.clear();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    window.localStorage.clear();
    jest.restoreAllMocks();
  });

  test('displays SplashScreen first and transitions to Welcome / CharacterSelectScreen after timer', () => {
    render(<App />);

    expect(screen.getByTestId('piko-splash-screen')).toBeInTheDocument();
    expect(screen.getByAltText(/PIKO — Getting things ready/i)).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(2100);
    });

    expect(screen.queryByTestId('piko-splash-screen')).not.toBeInTheDocument();
    expect(screen.getByTestId('piko-character-select-screen')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Let's Explore Emotions!/i })).toBeInTheDocument();
  });

  test('renders Wireframe 24 layout: top-left authentic PIKO logo, top-right controls, speech bubble, Start button, hero character, 5 thumbnails, and name pill', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));

    expect(screen.getByRole('img', { name: /PIKO logo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Language: English/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sound On/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Help/i })).toBeInTheDocument();
    expect(screen.getByTestId('welcome-parent-area-btn')).toBeInTheDocument();

    const expectedNames = [
      ['character-40', 'Sora'],
      ['character-24', 'Mani'],
      ['character-27', 'Piko'],
      ['character-9', 'Aro'],
      ['character-62', 'Nai'],
    ];
    expect(PIKO_CHARACTERS.map((c) => [c.id, c.name])).toEqual(expectedNames);

    const heroImg = screen.getByTestId('selected-character-hero-img');
    expect(heroImg).toHaveAttribute('alt', 'Piko — selected character');
    expect(screen.getByTestId('selected-character-name-label')).toHaveTextContent('Piko');
    expect(screen.getByTestId(`character-card-${DEFAULT_CHARACTER_ID}`)).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  test('clicking a thumbnail updates the large character, selected outline, and name label, and Start navigates to the Interactive World Map', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));

    const soraThumb = screen.getByTestId('character-card-character-40');
    const pikoThumb = screen.getByTestId('character-card-character-27');
    const naiThumb = screen.getByTestId('character-card-character-62');

    fireEvent.click(soraThumb);
    expect(soraThumb).toHaveAttribute('aria-checked', 'true');
    expect(pikoThumb).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('selected-character-hero-img')).toHaveAttribute(
      'alt',
      'Sora — selected character'
    );
    expect(screen.getByTestId('selected-character-name-label')).toHaveTextContent('Sora');

    fireEvent.click(naiThumb);
    expect(naiThumb).toHaveAttribute('aria-checked', 'true');
    expect(soraThumb).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('selected-character-hero-img')).toHaveAttribute(
      'alt',
      'Nai — selected character'
    );
    expect(screen.getByTestId('selected-character-name-label')).toHaveTextContent('Nai');

    // Click Start -> navigates to Interactive World Map
    fireEvent.click(screen.getByTestId('character-select-start-btn'));
    expect(screen.queryByTestId('piko-character-select-screen')).not.toBeInTheDocument();
    expect(screen.getByTestId('piko-world-map-screen')).toBeInTheDocument();
  });

  test('WorldMapScreen renders all 6 houses with House 1 available, House 2 locked initially (with isometric lock overlay #31), and Houses 3-6 locked as Coming Soon', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));
    fireEvent.click(screen.getByTestId('character-select-start-btn'));

    expect(screen.getByTestId('piko-world-map-screen')).toBeInTheDocument();

    const house1 = screen.getByTestId('map-house-1');
    const house2 = screen.getByTestId('map-house-2');
    const house3 = screen.getByTestId('map-house-3');
    const house4 = screen.getByTestId('map-house-4');
    const house5 = screen.getByTestId('map-house-5');
    const house6 = screen.getByTestId('map-house-6');

    expect(house1).toHaveAttribute('data-status', 'available');
    expect(house1).toHaveAttribute('aria-disabled', 'false');

    expect(house2).toHaveAttribute('data-status', 'locked');
    expect(house2).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('house-2-lock-overlay-asset')).toBeInTheDocument();

    [house3, house4, house5, house6].forEach((houseBtn, idx) => {
      expect(houseBtn).toHaveAttribute('data-status', 'coming-soon');
      expect(houseBtn).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByTestId(`house-${idx + 3}-lock-overlay-asset`)).toBeInTheDocument();
    });

    // Clicking locked House 2 or Coming Soon House 3 does not navigate away from map
    fireEvent.click(house2);
    expect(screen.getByText(/Complete House 1 first to unlock House 2!/i)).toBeInTheDocument();
    expect(screen.getByTestId('piko-world-map-screen')).toBeInTheDocument();

    fireEvent.click(house3);
    expect(screen.getByText(/House 3 .* is Coming Soon!/i)).toBeInTheDocument();
    expect(screen.getByTestId('piko-world-map-screen')).toBeInTheDocument();

    // Back button returns to Welcome / Character Select screen
    fireEvent.click(screen.getByRole('button', { name: /Back to character selection/i }));
    expect(screen.getByTestId('piko-character-select-screen')).toBeInTheDocument();
  });

  test('Phase 3: Level 1 (Playroom #25 & #34) and Level 2 (Garden #28 & #1) render distinct original Figma backgrounds, story intros, and preserve selected character', () => {
    // Render Level 1 with Mani (character-24)
    const { unmount } = render(
      <ActivityScreen
        childName="Mani"
        selectedCharacterId="character-24"
        level={1}
        settings={{ soundOn: false }}
        onGoHome={jest.fn()}
        onLevelComplete={jest.fn()}
      />
    );

    expect(screen.getByTestId('piko-gameplay-screen-level-1')).toBeInTheDocument();
    expect(screen.getByTestId('gameplay-scene-background-img')).toHaveAttribute(
      'data-asset-id',
      '#25'
    );
    expect(screen.getByTestId('level-intro-panel')).toBeInTheDocument();
    expect(screen.getByTestId('level-story-illustration-img')).toHaveAttribute(
      'data-asset-id',
      '#34'
    );
    expect(screen.getByText(/Level 1: The Playroom Block Tower/i)).toBeInTheDocument();

    // Start Level 1 activity -> transitions to countdown & split-card gameplay with Mani
    fireEvent.click(screen.getByTestId('start-level-activity-btn'));
    expect(screen.getByTestId('gameplay-active-stage')).toBeInTheDocument();
    expect(screen.getByTestId('gameplay-selected-character-img')).toHaveAttribute(
      'alt',
      expect.stringContaining('Mani')
    );

    unmount();

    // Render Level 2 with Aro (character-9)
    render(
      <ActivityScreen
        childName="Aro"
        selectedCharacterId="character-9"
        level={2}
        settings={{ soundOn: false }}
        onGoHome={jest.fn()}
        onLevelComplete={jest.fn()}
      />
    );

    expect(screen.getByTestId('piko-gameplay-screen-level-2')).toBeInTheDocument();
    expect(screen.getByTestId('gameplay-scene-background-img')).toHaveAttribute(
      'data-asset-id',
      '#28'
    );
    expect(screen.getByTestId('level-story-illustration-img')).toHaveAttribute(
      'data-asset-id',
      '#1'
    );
    expect(screen.getByText(/Level 2: The Kite in the Garden Tree/i)).toBeInTheDocument();
  });

  test('Phase 3: Early exit from gameplay returns to Map without marking level completed or unlocking Level 2', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));
    fireEvent.click(screen.getByTestId('character-select-start-btn'));

    // Click House 1 -> enters Level 1 after 320ms squash-and-stretch transition
    fireEvent.click(screen.getByTestId('map-house-1'));
    act(() => {
      jest.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('piko-gameplay-screen-level-1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('start-level-activity-btn'));

    // Exit early before completing 5 rounds
    fireEvent.click(screen.getByTestId('gameplay-back-to-map-btn'));

    expect(screen.getByTestId('piko-world-map-screen')).toBeInTheDocument();
    expect(getCompletedLevels()).toEqual([]);
    expect(screen.getByTestId('map-house-2')).toHaveAttribute('data-status', 'locked');
  });

  test('unlocks House 2 only after Level 1 is completed and never unlocks Houses 3-6', () => {
    expect(getCompletedLevels()).toEqual([]);
    expect(getHouseStatus(1, [])).toBe('available');
    expect(getHouseStatus(2, [])).toBe('locked');
    expect(getHouseStatus(3, [])).toBe('coming-soon');

    // Mark Level 1 completed
    const updated1 = markLevelCompleted(1);
    expect(updated1).toEqual([1]);
    expect(window.localStorage.getItem(LEVEL_PROGRESS_STORAGE_KEY)).toBe(JSON.stringify([1]));

    // Mark Level 2 completed
    const updated2 = markLevelCompleted(2);
    expect(updated2).toEqual([1, 2]);
    // Attempting to mark unimplemented Level 3 is ignored
    expect(markLevelCompleted(3)).toEqual([1, 2]);
    expect(getHouseStatus(3, [1, 2])).toBe('coming-soon');
    expect(getHouseStatus(6, [1, 2])).toBe('coming-soon');
  });

  test('Phase 4: ParentPinModal (Figma 217:7474) renders 4 PIN dots and keypad, does not expose PIN hint publicly, rejects wrong PIN, and unlocks ParentDashboard on valid PIN', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));

    // Open Parent Access from Welcome screen
    fireEvent.click(screen.getByTestId('welcome-parent-area-btn'));

    const modal = screen.getByTestId('parent-pin-modal');
    expect(modal).toBeInTheDocument();
    expect(screen.getByText('Parent Access')).toBeInTheDocument();
    expect(screen.getByText('Enter your 4-digit PIN to continue.')).toBeInTheDocument();

    // Ensure PIN "1234" is never displayed publicly as a hint
    expect(modal.textContent).not.toMatch(/Default:\s*1234|Try\s*1234|Hint/i);

    // Enter wrong PIN (9999) via keypad buttons
    fireEvent.click(screen.getByTestId('pin-key-9'));
    fireEvent.click(screen.getByTestId('pin-key-9'));
    fireEvent.click(screen.getByTestId('pin-key-9'));
    fireEvent.click(screen.getByTestId('pin-key-9'));

    act(() => {
      jest.advanceTimersByTime(150);
    });

    expect(screen.getByTestId('pin-error-message')).toHaveTextContent(/Incorrect PIN/i);
    expect(screen.queryByTestId('piko-parent-dashboard')).not.toBeInTheDocument();

    // Enter valid PIN (1234) and unlock Parent Dashboard
    fireEvent.click(screen.getByTestId('pin-key-1'));
    fireEvent.click(screen.getByTestId('pin-key-2'));
    fireEvent.click(screen.getByTestId('pin-key-3'));
    fireEvent.click(screen.getByTestId('pin-key-4'));

    act(() => {
      jest.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('piko-parent-dashboard')).toBeInTheDocument();
  });

  test('Phase 4: ParentDashboard (Wireframe 17) displays real progress data, handles empty history gracefully, and marks subscription plans as Demo UI Only', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new Error('Offline test mode'));

    const handleGoBack = jest.fn();
    const { rerender } = render(
      <ParentDashboard
        completedLevels={[]}
        onGoBack={handleGoBack}
        settings={{ soundOn: false }}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-history-empty')).toBeInTheDocument();
    });

    // Empty state: 0 of 2 levels completed, 0 activities
    expect(screen.getByTestId('dashboard-completed-levels-count')).toHaveTextContent(
      '0 of 2 Available Levels Completed'
    );
    expect(screen.getByTestId('metric-activities-count')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-emotions-ratio')).toHaveTextContent('0/0');
    expect(screen.getByTestId('practice-empty-state')).toBeInTheDocument();

    // Open subscription plans modal -> verify Demo UI notice
    fireEvent.click(screen.getByTestId('dashboard-manage-plan-btn'));
    expect(screen.getByTestId('subscription-plans-modal')).toBeInTheDocument();
    expect(
      screen.getByText(/Demo UI Preview Only • No Live Billing/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('close-plans-modal-btn'));

    // Rerender with Level 1 completed
    rerender(
      <ParentDashboard
        completedLevels={[1]}
        onGoBack={handleGoBack}
        settings={{ soundOn: false }}
      />
    );
    expect(screen.getByTestId('dashboard-completed-levels-count')).toHaveTextContent(
      '1 of 2 Available Levels Completed'
    );
    expect(screen.getByTestId('dashboard-level-badge-1')).toHaveTextContent('Completed');
    expect(screen.getByTestId('dashboard-level-badge-3')).toHaveTextContent('Coming Soon');

    fetchSpy.mockRestore();
  });

  test('Phase 3 & 5: CameraView handles permission denial and unavailable camera errors gracefully with Retry button', async () => {
    // Mock getUserMedia to reject with NotAllowedError
    const originalMediaDevices = navigator.mediaDevices;
    const mockGetUserMedia = jest.fn().mockRejectedValueOnce(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      writable: true,
      value: { getUserMedia: mockGetUserMedia },
    });

    const faceapi = require('face-api.js');
    jest
      .spyOn(faceapi.nets.tinyFaceDetector, 'loadFromUri')
      .mockResolvedValueOnce();
    jest
      .spyOn(faceapi.nets.faceExpressionNet, 'loadFromUri')
      .mockResolvedValueOnce();

    render(
      <CameraView
        targetEmotion="happy"
        onSuccess={jest.fn()}
        activeDetection={true}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('camera-error-state')).toBeInTheDocument();
    });

    expect(screen.getByText(/Camera Permission Needed/i)).toBeInTheDocument();
    expect(screen.getByTestId('camera-retry-btn')).toBeInTheDocument();

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      writable: true,
      value: originalMediaDevices,
    });
  });

  test('normalizes frontend/backend progress fields (childName/child_name, starsEarned/stars_earned) and preserves localStorage history', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockRejectedValueOnce(new Error('Backend offline in test'));

    const record = normalizeHistoryRecord({
      child_name: 'Sora',
      emotion: 'happy',
      detected_emotion: 'happy',
      success: true,
      level: 1,
      stars_earned: 3,
    });

    expect(record.childName).toBe('Sora');
    expect(record.child_name).toBe('Sora');
    expect(record.starsEarned).toBe(3);
    expect(record.stars_earned).toBe(3);
    expect(record.level).toBe(1);

    const saved = await saveProgress({
      id: 'test-progress-1',
      child_name: 'Mani',
      emotion: 'sad',
      success: true,
      level: 1,
      stars_earned: 2,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, requestOptions] = fetchSpy.mock.calls[0];
    const sentPayload = JSON.parse(requestOptions.body);
    expect(sentPayload.childName).toBe('Mani');
    expect(sentPayload.child_name).toBe('Mani');
    expect(sentPayload.starsEarned).toBe(2);
    expect(sentPayload.stars_earned).toBe(2);

    expect(saved.success).toBe(true);
    expect(saved.record.childName).toBe('Mani');
    expect(saved.record.starsEarned).toBe(2);

    const stored = JSON.parse(window.localStorage.getItem(HISTORY_STORAGE_KEY));
    expect(stored).toHaveLength(1);
    expect(stored[0].childName).toBe('Mani');
    expect(stored[0].child_name).toBe('Mani');
    expect(stored[0].starsEarned).toBe(2);
    expect(stored[0].stars_earned).toBe(2);

    fetchSpy.mockRestore();
  });

  test('persists selected character ID in localStorage and supports keyboard arrow navigation', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));

    fireEvent.click(screen.getByTestId('character-card-character-24'));
    expect(window.localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe('character-24');

    cleanup();
    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));
    expect(screen.getByTestId('character-card-character-24')).toHaveAttribute(
      'aria-checked',
      'true'
    );

    const maniThumb = screen.getByTestId('character-card-character-24');
    const pikoThumb = screen.getByTestId('character-card-character-27');
    maniThumb.focus();
    fireEvent.keyDown(maniThumb, { key: 'ArrowRight' });
    expect(pikoThumb).toHaveAttribute('aria-checked', 'true');
  });
});
