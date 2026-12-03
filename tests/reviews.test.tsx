import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReviewsSection } from '@/features/library/reviews';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, args?: { value?: number }) => args?.value ? `${args.value} din 5` : key, i18n: { language: 'ro' } }) }));
jest.mock('@/features/community/api', () => ({ imageUrl: (path: string) => `https://example.test/${path}` }));
jest.mock('@/features/library/api', () => ({
  workReviews: jest.fn(),
  setRating: jest.fn(),
  upsertReview: jest.fn(),
  deleteReview: jest.fn(),
}));
const api = jest.requireMock('@/features/library/api');

beforeEach(() => {
  jest.clearAllMocks();
  let rating: number | null = null;
  api.workReviews.mockImplementation(async () => ({ mine: { rating, review: null, canReview: true }, reviews: [], stats: null }));
  api.setRating.mockImplementation(async (_workId: string, value: number | null) => { rating = value; });
});

test('rating stars are accessible, select and clear the current rating', async () => {
  await render(<ReviewsSection workId="w" isPublished />);
  await screen.findByText('library.yourReview');
  await fireEvent.press(screen.getByLabelText('3 din 5'));
  await waitFor(() => expect(api.setRating).toHaveBeenCalledWith('w', 3));
  await fireEvent.press(screen.getByLabelText('3 din 5'));
  await waitFor(() => expect(api.setRating).toHaveBeenCalledWith('w', null));
});

test('unpublished work has no review section', async () => {
  await render(<ReviewsSection workId="w" isPublished={false} />);
  expect(screen.queryByText('library.reviews')).toBeNull();
});

test('ineligible authors do not see their review form', async () => {
  api.workReviews.mockResolvedValue({ mine: { rating: null, review: null, canReview: false }, reviews: [] });
  await render(<ReviewsSection workId="w" isPublished />);
  await screen.findByText('library.reviews');
  expect(screen.queryByText('library.yourReview')).toBeNull();
});

test('shows the reviewer’s uploaded avatar when available', async () => {
  api.workReviews.mockResolvedValue({
    mine: { rating: null, review: null, canReview: false },
    reviews: [{ id: 'r', body: 'Lovely', createdAt: '2026-01-01', updatedAt: '2026-01-01', authorId: 'a', authorName: 'Ana', avatarPath: 'a/avatar.jpg', rating: 4 }],
  });
  await render(<ReviewsSection workId="w" isPublished />);
  expect(await screen.findByTestId('review-avatar')).toBeOnTheScreen();
});


test('shows a quiet message when there are too few ratings', async () => {
  api.workReviews.mockResolvedValue({ mine: { rating: null, review: null, canReview: true }, reviews: [], stats: null });
  await render(<ReviewsSection workId="w" isPublished />);
  expect(await screen.findByText('library.fewRatings')).toBeOnTheScreen();
  expect(screen.queryByText('3,4')).toBeNull();
});

test('shows the average and five ordered percentage bars when statistics exist', async () => {
  api.workReviews.mockResolvedValue({
    mine: { rating: null, review: null, canReview: true }, reviews: [],
    stats: { average: 3.4, count: 7, distribution: [29, 28, 14, 14, 15] },
  });
  await render(<ReviewsSection workId="w" isPublished />);
  expect(await screen.findByText('3,4')).toBeOnTheScreen();
  expect(screen.getByText('★★★☆☆')).toBeOnTheScreen();
  expect(screen.getByText('29%')).toBeOnTheScreen();
  expect(screen.getByText('28%')).toBeOnTheScreen();
  expect(screen.getAllByText('14%')).toHaveLength(2);
  expect(screen.getByText('15%')).toBeOnTheScreen();
});

test('refreshes statistics after a rating is changed', async () => {
  api.workReviews
    .mockResolvedValueOnce({ mine: { rating: null, review: null, canReview: true }, reviews: [], stats: null })
    .mockResolvedValueOnce({ mine: { rating: 3, review: null, canReview: true }, reviews: [], stats: { average: 3.4, count: 5, distribution: [20, 20, 20, 20, 20] } });
  await render(<ReviewsSection workId="w" isPublished />);
  await screen.findByText('library.yourReview');
  await fireEvent.press(screen.getByLabelText('3 din 5'));
  expect(await screen.findByText('3,4')).toBeOnTheScreen();
});
