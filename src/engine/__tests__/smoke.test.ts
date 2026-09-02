describe('jest harness', () => {
  it('runs TypeScript tests', () => {
    const days = (n: number): number => n * 24 * 60 * 60 * 1000;
    expect(days(7)).toBe(604_800_000);
  });
});
