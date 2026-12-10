import * as Location from "expo-location";

import { locationAccess, setLocationAccess } from "@/features/map/location-access";
import * as storage from "@/lib/storage";

jest.mock("expo-location", () => ({ requestForegroundPermissionsAsync: jest.fn() }));
jest.mock("@/lib/storage", () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const permission = jest.mocked(Location.requestForegroundPermissionsAsync);

beforeEach(() => jest.clearAllMocks());

test("is off until the reader turns it on", async () => {
  jest.mocked(storage.getItem).mockResolvedValue(null);
  expect(await locationAccess()).toBe(false);
});

test("turning it on asks the phone, and keeps it", async () => {
  permission.mockResolvedValue({ status: "granted" } as Awaited<ReturnType<typeof permission>>);
  expect(await setLocationAccess(true)).toBe(true);
  expect(storage.setItem).toHaveBeenCalledWith("lisette.map.location", "on");
});

test("stays off when the phone refuses", async () => {
  permission.mockResolvedValue({ status: "denied" } as Awaited<ReturnType<typeof permission>>);
  expect(await setLocationAccess(true)).toBe(false);
  expect(storage.setItem).toHaveBeenCalledWith("lisette.map.location", "off");
});

test("turning it off asks nothing", async () => {
  expect(await setLocationAccess(false)).toBe(false);
  expect(permission).not.toHaveBeenCalled();
  expect(storage.setItem).toHaveBeenCalledWith("lisette.map.location", "off");
});
