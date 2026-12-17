import { renderHook } from "@testing-library/react-native";

import { useMapFocus } from "@/features/map/map-camera";

test("keeps manual zoom when the DOM bridge resends the selected place", async () => {
  const map = { current: { jumpTo: jest.fn(), flyTo: jest.fn() } };
  const focus = { lng: 21.228811, lat: 45.757053, animate: false, requestId: 1 };
  const { rerender } = await renderHook((target: typeof focus) => useMapFocus(map, target, true), { initialProps: focus });
  expect(map.current.jumpTo).toHaveBeenCalledTimes(1);

  await rerender({ ...focus });
  expect(map.current.jumpTo).toHaveBeenCalledTimes(1);

  await rerender({ ...focus, requestId: 2 });
  expect(map.current.jumpTo).toHaveBeenCalledTimes(2);
});
