import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { Button } from '../components/Button';

describe('Button component', () => {
  it('renders title and calls onPress when tapped', async () => {
    const onPress = jest.fn();
    const { getByText } = await render(
      <Button title="Check Connection" onPress={onPress} />,
    );

    const label = getByText('Check Connection');
    expect(label).toBeTruthy();

    fireEvent.press(label);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
