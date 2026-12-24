import { AddCheckinParticipantResponse, ErrorResponse, StatusError, GetAccountResponse, GetAllAccountsResponse, GetCheckinParticipantsResponse, GetKeysResponse, GetUserAccountResponse, GetAllUserAccountsResponse, GetAccountLinksResponse, GetEventsWithYearsResponse, ModifyEventResponse, EventYearResponse, ModifyAccountResponse, ModifyKeyResponse } from '../../Interfaces/responses';
import { AuthTokens } from '../../Interfaces/types';
import { authenticationService } from '../_services/authentication.service';

export function handleResponse(response: Response) {
    return response.text().then(text => {
        let dataVal: ModifyKeyResponse | GetKeysResponse | GetAccountResponse | GetAllAccountsResponse | ModifyAccountResponse | GetCheckinParticipantsResponse | AddCheckinParticipantResponse | GetUserAccountResponse | GetAllUserAccountsResponse | GetAccountLinksResponse | GetEventsWithYearsResponse | ModifyEventResponse | EventYearResponse | ErrorResponse | null = null;
        if (text.length > 0) {
            dataVal = JSON.parse(text) as typeof dataVal;
        }
        const data: { 
                    data: ModifyKeyResponse | GetKeysResponse | GetAccountResponse | GetAllAccountsResponse | ModifyAccountResponse | GetCheckinParticipantsResponse | AddCheckinParticipantResponse | GetUserAccountResponse | GetAllUserAccountsResponse | GetAccountLinksResponse | GetEventsWithYearsResponse | ModifyEventResponse | EventYearResponse | ErrorResponse | AuthTokens | null,
                    status: number
                } = { data: dataVal, status: response.status }
        if (!response.ok) {
            if ([401, 403].indexOf(response.status) !== -1) {
                // auto logout if 401 Unauthorized or 403 Forbidden response returned from api
                authenticationService.logout().catch(()=>{});
            }
            const dta = data.data as ErrorResponse
            const message = (dta && dta.message) || response.statusText;
            return Promise.reject(new StatusError(message, response.status));
        }
        return data;
    });
}

export function handleResponseNoLogout(response: Response) {
    return response.text().then(text => {
        let dataVal: ModifyKeyResponse | GetKeysResponse | GetAccountResponse | GetAllAccountsResponse | ModifyAccountResponse | GetCheckinParticipantsResponse | AddCheckinParticipantResponse | GetUserAccountResponse | GetAllUserAccountsResponse | GetAccountLinksResponse | GetEventsWithYearsResponse | ModifyEventResponse | EventYearResponse | ErrorResponse | null = null;
        if (text.length > 0) {
            dataVal = JSON.parse(text) as typeof dataVal;
        }
        const data: { 
                    data: ModifyKeyResponse | GetKeysResponse | GetAccountResponse | GetAllAccountsResponse | ModifyAccountResponse | GetCheckinParticipantsResponse | AddCheckinParticipantResponse | GetUserAccountResponse | GetAllUserAccountsResponse | GetAccountLinksResponse | GetEventsWithYearsResponse | ModifyEventResponse | EventYearResponse | ErrorResponse | AuthTokens | null,
                    status: number
                } = { data: dataVal, status: response.status }
        if (!response.ok) {
            const dta = data.data as ErrorResponse
            const message = (dta && dta.message) || response.statusText;
            return Promise.reject(new StatusError(message, response.status));
        }
        return data;
    });
}