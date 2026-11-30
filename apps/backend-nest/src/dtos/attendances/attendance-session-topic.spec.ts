import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { AttendanceSessionTopicDto } from './attendance-session-topic.dto';

describe('AttendanceSessionTopicDto', () => {
  it('trims and validates topic and activity independently', () => {
    const dto = plainToInstance(AttendanceSessionTopicDto, {
      topic: '  Controlador de versiones  ',
      activity: '  Introducción a Git  ',
    });

    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.topic).toBe('Controlador de versiones');
    expect(dto.activity).toBe('Introducción a Git');
  });

  it('normalizes empty values to null and permits either field to be omitted', () => {
    const dto = plainToInstance(AttendanceSessionTopicDto, { activity: '  ' });

    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.topic).toBeUndefined();
    expect(dto.activity).toBeNull();
  });

  it('rejects values longer than 255 characters or with a non-text type', () => {
    const dto = plainToInstance(AttendanceSessionTopicDto, {
      topic: 'a'.repeat(256),
      activity: 42,
    });

    expect(validateSync(dto)).toHaveLength(2);
  });
});
