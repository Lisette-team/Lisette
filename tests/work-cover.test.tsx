import { render, screen } from '@testing-library/react-native';
import { COVER_TITLE_COLORS, WorkCover } from '@/ui/work-cover';

test('large covers show the full title and small covers keep the initial', async () => {
 await render(<WorkCover title="The Long Story" size={100} />);
 expect(screen.getByText('The Long Story', { includeHiddenElements: true })).toBeOnTheScreen();
 await render(<WorkCover title="Another Story" size={50} />);
 expect(screen.getByText('A', { includeHiddenElements: true })).toBeOnTheScreen();
});

test('an uploaded cover replaces the generated cover', async () => {
 await render(<WorkCover title="A title" size={100} coverPath="user/covers/photo.jpg" />);
 expect(screen.getByTestId('uploaded-work-cover')).toBeOnTheScreen();
 expect(screen.queryByText('A title', { includeHiddenElements: true })).toBeNull();
});

test('depth adds page edges to both generated and uploaded covers', async () => {
  const generated = await render(<WorkCover title="A story" size={100} depth />);
  expect(generated.getByTestId('work-cover-pages', { includeHiddenElements: true })).toBeOnTheScreen();
  await generated.unmount();
  const uploaded = await render(<WorkCover title="A story" size={100} coverPath="owner/photo.jpg" depth />);
  expect(uploaded.getByTestId('work-cover-pages', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(uploaded.getByTestId('uploaded-work-cover', { includeHiddenElements: true })).toBeOnTheScreen();
});

test('a deep cover renders a hardcover board, spine highlight and contact shadow', async () => {
  const view = await render(<WorkCover title="The book" size={120} depth />);
  expect(view.getByTestId('work-cover-board', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(view.getByTestId('work-cover-spine-highlight', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(view.getByTestId('work-cover-contact-shadow', { includeHiddenElements: true })).toBeOnTheScreen();
});

test('a title colour writes the title over an uploaded cover, in that colour from the set', async () => {
  await render(<WorkCover title="The Long Story" size={120} coverPath="owner/photo.jpg" titleColor={3} />);
  expect(screen.getByText('The Long Story')).toHaveStyle({ color: COVER_TITLE_COLORS[3] });
});

test('without a title colour, or on a small cover, the image stays bare', async () => {
  const bare = await render(<WorkCover title="The Long Story" size={120} coverPath="owner/photo.jpg" />);
  expect(bare.queryByText('The Long Story')).toBeNull();
  await bare.unmount();
  await render(<WorkCover title="The Long Story" size={50} coverPath="owner/photo.jpg" titleColor={1} />);
  expect(screen.queryByText('The Long Story')).toBeNull();
});
