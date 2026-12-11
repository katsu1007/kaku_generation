"""Guard the F3 office floor and openings using a real-UI comparison capture."""
import json
import sys
from pathlib import Path

def verify(path):
    r = json.loads(Path(path).read_text())['fix_tests1/F3_small_office']
    errors = []
    office = [f for f in r['faces'] if f['name'] == '事務室']
    selection = [] if len(office) != 1 else [room for room in r['rooms'] if office[0]['i'] in room['faces']]
    if len(office) != 1 or (office and str(office[0]['i']) in r['off']):
        errors.append('office is missing, ambiguous or marked outside')
    if len(office) == 1 and abs(office[0]['area'] - 49.70) > .015:
        errors.append(f"office face area {office[0]['area']:.3f} m², expected 49.70 m²")
    if len(selection) != 1:
        errors.append('office is absent from normal bulk room creation')
    else:
        room = selection[0]
        if abs(room['estimate'] - 49.70) > .011:
            errors.append(f"office floor estimate {room['estimate']:.2f} m², expected 49.70 m²")
        widths = sorted(round(o['len'], 2) for o in room['openRuns'] if o['ty'] == 'd')
        if widths != [.81,.82]:
            errors.append(f'office door widths {widths}, expected 0.81 and 0.82 m')
        length = sum(o['len'] for o in room['openRuns'])
        if abs(length-2.43) > .011:
            errors.append(f'office openings total {length:.2f} m, expected 2.43 m')
    opening = sum(o['len'] for runs in r['open'].values() for o in runs)
    if abs(opening-7.02) > .011:
        errors.append(f'drawing openings total {opening:.2f} m, expected 7.02 m')
    if errors:
        raise AssertionError('\n'.join(errors))
    print(f'{path}: office 49.70 m² and eligible; 2 doors; openings 2.43 m office / 7.02 m drawing')

if __name__ == '__main__':
    for path in sys.argv[1:]:
        verify(path)
