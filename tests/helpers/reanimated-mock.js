/* global jest */
// Reanimated 4 and Worklets need their native runtime, which Jest does not have. As the Reanimated docs
// recommend, both are replaced by the mocks they ship: shared values and styles work, animations jump to
// their end value and reactions do not run.
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
